import { ShieldCheck } from 'lucide-react';

interface AuthGateCardProps {
  title: string;
  description: string;
  onSignIn: () => void;
  loading?: boolean;
}

export function AuthGateCard({ title, description, onSignIn, loading }: AuthGateCardProps) {
  return (
    <div className="max-w-lg mx-auto bg-white border border-[#E6E6E1] rounded-xl p-8 md:p-10 text-center my-8">
      <div className="w-12 h-12 mx-auto rounded-lg bg-[#F1F1EE] flex items-center justify-center text-[#18181B]">
        <ShieldCheck className="w-6 h-6" strokeWidth={1.6} />
      </div>
      <h2 className="mt-5 text-2xl font-semibold tracking-[-0.02em] text-[#18181B]">{title}</h2>
      <p className="mt-2.5 text-sm text-[#5C5C63] leading-relaxed">{description}</p>
      <button
        type="button"
        disabled={loading}
        onClick={onSignIn}
        className="mt-7 inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-medium text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
      >
        <span>{loading ? 'Menghubungkan...' : 'Masuk dengan Google'}</span>
      </button>
      <p className="mt-4 text-xs text-[#71717A]">
        Autentikasi aman melalui akun Google terverifikasi. Data penyewa disimpan privat.
      </p>
    </div>
  );
}
