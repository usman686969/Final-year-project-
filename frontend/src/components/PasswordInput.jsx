import React, { useState } from "react";
import { IoEyeOutline, IoEyeOffOutline } from "react-icons/io5";

// Password field with a show/hide toggle. Accepts the same props as <input>.
const PasswordInput = (props) => {
  const [visible, setVisible] = useState(false);
  return (
    <div className="password-input">
      <input {...props} type={visible ? "text" : "password"} />
      <button
        type="button"
        className="password-toggle"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        title={visible ? "Hide password" : "Show password"}
      >
        {visible ? <IoEyeOffOutline size={18} /> : <IoEyeOutline size={18} />}
      </button>
    </div>
  );
};

export default PasswordInput;
