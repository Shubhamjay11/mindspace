// MindSpace mark: a sun rising over the horizon (the outlook) above a note line (the capture).
export function LogoMark({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" fill="none" aria-hidden="true" className={className}>
      <rect width="512" height="512" rx="116" fill="#2B2340" />
      <path d="M156 270a100 100 0 0 1 200 0Z" fill="#FFB042" />
      <rect x="100" y="292" width="312" height="30" rx="15" fill="#F6F8FA" />
      <rect x="172" y="362" width="168" height="22" rx="11" fill="#F6F8FA" fillOpacity="0.42" />
    </svg>
  );
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className="font-display text-[17px] font-extrabold tracking-[-0.01em] text-ink">MindSpace</span>
    </span>
  );
}
