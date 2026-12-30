const { randomUUID } = require("crypto");
const fs = require("fs/promises");
const path = require("path");
const { put, get, del } = require("@vercel/blob");
const Resume = require("../models/Resume");

const resumeTypes = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

function tokenFor(access) {
  const key = access === "private" ? "RESUME_BLOB_READ_WRITE_TOKEN" : "IMAGE_BLOB_READ_WRITE_TOKEN";
  if (!process.env[key]) {
    throw Object.assign(new Error(`Upload storage is not configured: ${key}`), { status: 503 });
  }
  return process.env[key];
}

async function upload(file, folder, access, persist) {
  const ext = path.extname(file.originalname).toLowerCase();
  const token = tokenFor(access);
  const blob = await put(`${folder}/${randomUUID()}${ext}`, file.buffer, {
    access,
    token,
    contentType: resumeTypes[ext.slice(1)] || file.mimetype,
  });
  try {
    return await persist(blob.url);
  } catch (error) {
    await deleteBlob(blob.url, access);
    throw error;
  }
}

function saveResume(file, fields) {
  return upload(file, "resumes", "private", (filePath) => Resume.create({ ...fields, filePath }));
}

function saveImage(document, field, file) {
  const folder = field === "logo" ? "company-logos" : "profile-pictures";
  return upload(file, folder, "public", (url) => {
    document[field] = url;
    return document.save();
  });
}

// Only send credentials to the expected Blob service, never to an external avatar URL.
const privateResume = /^https:\/\/[a-z0-9-]+\.private\.blob\.vercel-storage\.com\/resumes\/[\w-]+\.(pdf|docx?)$/i;
const publicImage = /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/(profile-pictures|company-logos)\/[\w-]+\.(jpe?g|png|webp)$/i;

function legacyPath(folder, value) {
  const name = path.win32.basename(value);
  if (!name || name === "." || name === "..") throw new Error("Invalid upload filename");
  return path.join(__dirname, "..", "uploads", folder, name);
}

async function readResume({ filePath }) {
  if (privateResume.test(filePath)) {
    const result = await get(filePath, { access: "private", token: tokenFor("private") });
    if (!result) return null;
    return Buffer.from(await new Response(result.stream).arrayBuffer());
  }
  if (!filePath || /^https?:/i.test(filePath)) return null;
  try {
    return await fs.readFile(legacyPath("resumes", filePath));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

// A failed cleanup must not turn a successful database update into a failed upload.
async function deleteBlob(url, access) {
  try {
    await del(url, { token: tokenFor(access) });
  } catch (error) {
    console.error("Blob cleanup failed", access, error.name);
  }
}

async function removeLocal(folder, value) {
  try {
    await fs.unlink(legacyPath(folder, value));
  } catch (error) {
    if (error.code !== "ENOENT") console.error("Upload cleanup failed", error.code);
  }
}

async function removeResume({ filePath }) {
  if (privateResume.test(filePath)) return deleteBlob(filePath, "private");
  if (filePath && !/^https?:/i.test(filePath)) await removeLocal("resumes", filePath);
}

async function removeUploadedImage(value) {
  if (publicImage.test(value)) return deleteBlob(value, "public");
  if (value?.startsWith("/uploads/images/")) await removeLocal("images", value);
}

module.exports = { resumeTypes, saveResume, saveImage, readResume, removeResume, removeUploadedImage };
