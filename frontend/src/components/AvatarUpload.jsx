import React, { useRef, useState } from "react";
import { IoCameraOutline } from "react-icons/io5";
import SafeImg from "./SafeImg.jsx";
import api from "../api/axios.js";
import { resolveUploadUrl } from "../utils/uploads.js";

/**
 * A circular click-to-upload image widget. Shows the current image (or a
 * text fallback, e.g. initials) with a camera-icon overlay on hover.
 * Uploads immediately on file selection and hands the raw response back
 * via onUploaded so the caller can update its own state.
 *
 * Props:
 *  - src:        current image path/URL (relative backend path or full URL)
 *  - fallback:   text shown when there's no image yet (e.g. "JD")
 *  - uploadUrl:  API endpoint to POST the file to
 *  - fieldName:  multipart field name the backend expects
 *  - size:       diameter in px
 *  - shape:      "circle" | "square" (square used for company logos)
 *  - onUploaded: (responseData) => void
 */
const AvatarUpload = ({
  src,
  fallback = "",
  uploadUrl,
  fieldName = "avatar",
  size = 72,
  shape = "circle",
  onUploaded,
}) => {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const handleFile = async (file) => {
    if (!file || uploading) return;
    const allowed = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      setError("Please upload a JPG, PNG, or WEBP image.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("Image must be under 2MB.");
      return;
    }
    setError("");
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append(fieldName, file);
      const res = await api.post(uploadUrl, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      onUploaded?.(res.data);
    } catch (err) {
      setError(err.response?.data?.message || "Upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  const resolved = resolveUploadUrl(src);
  const radius = shape === "circle" ? "50%" : "12px";

  return (
    <div style={{ display: "inline-flex", flexDirection: "column", alignItems: "center" }}>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={(e) => {
          handleFile(e.target.files[0]);
          e.target.value = ""; // allow picking the same file again after an error
        }}
      />
      <div
        className="avatar-upload-circle"
        style={{ width: size, height: size, borderRadius: radius }}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        role="button"
        tabIndex={0}
        aria-label="Change image"
        title="Click to change image"
      >
        <SafeImg
          src={resolved}
          style={{ borderRadius: radius }}
          fallback={<span style={{ fontSize: size * 0.32 }}>{fallback}</span>}
        />
        <div className="avatar-upload-overlay" style={{ borderRadius: radius }}>
          {uploading ? <span className="spinner" /> : <IoCameraOutline size={Math.max(16, size * 0.3)} aria-hidden="true" />}
        </div>
      </div>
      {error && <p className="field-error" style={{ marginTop: 8, textAlign: "center" }}>{error}</p>}
    </div>
  );
};

export default AvatarUpload;
