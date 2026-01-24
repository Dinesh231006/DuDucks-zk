import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";

export default function LandingPage() {
  return (
    <div className="relative min-h-screen w-full bg-black overflow-hidden flex flex-col">

      {/* Background grid */}
      <div
        className="absolute inset-0 opacity-[0.05]"
        style={{
          backgroundImage: "radial-gradient(#333333 1px, transparent 1px)",
          backgroundSize: "32px 32px",
        }}
      />

      {/* Main hero container */}
      <main className="flex flex-1 items-center justify-center">
        <div className="z-10 flex flex-col items-center text-center px-6 w-full max-w-5xl gap-8 animate-fade-in-up">

          {/* Logo */}
          <div className="transform hover:scale-105 transition-transform duration-500">
            <Image
              src="/images/logo.png"
              alt="DuDucks Logo"
              width={180}
              height={180}
              className="drop-shadow-2xl mx-auto"
              priority
            />
          </div>

          {/* Title */}
          <h1 className="text-6xl md:text-8xl lg:text-[9rem] font-black text-white tracking-tighter leading-[0.95] select-none">
            DuDucks
          </h1>

          {/* Subtitle */}
          <p className="text-[#a1a1aa] text-lg md:text-xl font-light tracking-wide max-w-2xl leading-relaxed">
            The Premier Privacy-Preserving Identity Verification Protocol
          </p>
        </div>
      </main>

      {/* CTA - Bottom Right */}
      <Link
        href="/verify"
        className="group fixed bottom-12 right-12 z-50 inline-flex items-center justify-center gap-2 w-40 h-14 bg-white text-black font-bold text-sm tracking-widest rounded-full
                   hover:bg-neutral-200 transition-all transform hover:scale-105 active:scale-95
                   shadow-[0_0_60px_-15px_rgba(255,255,255,0.5)]"
      >
        <span>Launch APP</span>
        <ArrowRight
          size={18}
          className="transition-transform group-hover:translate-x-1"
        />
      </Link>

      {/* Footer */}
      <footer className="absolute bottom-8 left-0 right-0 flex justify-center items-center gap-6 text-[10px] text-[#52525b] uppercase tracking-[0.25em] font-bold opacity-60">
        <span>ZK POWERED</span>
        <span>•</span>
        <span>SEPOLIA TESTNET</span>
        <span>•</span>
        <span>v2.0.4</span>
      </footer>
    </div>
  );
}
