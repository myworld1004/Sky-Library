"use client";

import { useId } from "react";

/** 휴대폰에서는 바로 카메라가 열리는 사진 버튼 */
export function PhotoButton({
  onPhoto,
  children,
  className = "",
  disabled,
}: {
  onPhoto: (file: File) => void;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className={`cursor-pointer ${disabled ? "pointer-events-none opacity-50" : ""} ${className}`}>
      {children}
      <input
        id={id}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        disabled={disabled}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // 같은 사진을 다시 골라도 동작하도록
          if (file) onPhoto(file);
        }}
      />
    </label>
  );
}
