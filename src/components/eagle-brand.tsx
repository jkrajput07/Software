import Image from "next/image";

export function EagleBrand({ compact = false, large = false }: {
  compact?: boolean;
  large?: boolean;
}) {
  const size = large ? 60 : 36;
  return (
    <div className="flex items-center gap-3">
      <Image
        src="/eagle-eye.png"
        alt={compact ? "Eagle Eye" : ""}
        width={size}
        height={size}
        className={large ? "rounded-2xl shadow-sm" : "rounded-lg"}
        unoptimized
        priority
      />
      {!compact && (
        <span className={large
          ? "text-3xl font-semibold tracking-tight text-slate-950 dark:text-white"
          : "whitespace-nowrap text-lg font-semibold tracking-tight text-slate-950 dark:text-white"}>
          Eagle Eye
        </span>
      )}
    </div>
  );
}

export function workspaceCaption(name: string) {
  return /^(OpsVault Control Center|Eagle Eye)$/i.test(name.trim()) ? "" : name;
}
