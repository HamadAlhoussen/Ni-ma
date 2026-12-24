import { useEffect, useState } from "react";
import { ImagePlus } from "lucide-react";
import { toast } from "sonner";
import { assetUrl } from "@/lib/format";

export function usePreview(file?: File) {
  const [url, set] = useState("");
  useEffect(() => {
    if (!file) {
      set("");
      return;
    }
    const src = URL.createObjectURL(file);
    set(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  return url;
}
export function MediaField({
  label,
  file,
  onChange,
  current,
  required = false,
}: {
  label: string;
  file?: File;
  onChange: (file?: File) => void;
  current?: string;
  required?: boolean;
}) {
  const preview = usePreview(file) || (current ? assetUrl(current) : "");
  return (
    <div className="min-w-0 rounded-lg border border-border bg-background p-4">
      <label className="relative flex cursor-pointer items-center gap-4 rounded-lg focus-within:ring-2 focus-within:ring-primary">
        {preview ? (
          <img
            className="size-16 rounded-lg bg-card object-contain"
            alt=""
            src={preview}
          />
        ) : (
          <ImagePlus className="size-10 shrink-0 text-primary" />
        )}
        <span className="min-w-0 flex-1">
          <strong className="block text-sm">{label}</strong>
          <span className="block truncate text-xs text-muted-foreground">
            {file?.name || "JPEG، PNG أو WebP حتى 5 ميغابايت"}
          </span>
          <span className="mt-1 block text-sm font-semibold text-primary">
            {preview ? "تغيير الصورة" : "اختيار صورة"}
          </span>
        </span>
        <input
          aria-label={label}
          className="absolute inset-0 w-full cursor-pointer opacity-0"
          type="file"
          required={required}
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (
              f &&
              (f.size > 5242880 ||
                !["image/jpeg", "image/png", "image/webp"].includes(f.type))
            ) {
              toast.error("اختر صورة JPEG أو PNG أو WebP حتى 5 ميغابايت");
              e.target.value = "";
              onChange();
              return;
            }
            onChange(f);
          }}
        />
      </label>
      {preview && !required ? (
        <button
          className="mt-2 text-sm text-danger-ink"
          type="button"
          onClick={(e) => {
            const input = e.currentTarget.parentElement?.querySelector("input");
            if (input) input.value = "";
            onChange();
          }}
        >
          إزالة الصورة
        </button>
      ) : null}
    </div>
  );
}
