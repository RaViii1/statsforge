"use client";

import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import Link from "next/link";

export default function LolBanner() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="relative overflow-hidden rounded-lg border border-zinc-800/80 hover:border-zinc-700/80 transition-colors"
    >
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat pointer-events-none"
        style={{
          backgroundImage: `url("/images/ahri.webp")`,
        }}
      />

      <div className="absolute inset-0 bg-zinc-950/75 pointer-events-none" />
      <div className="absolute inset-0 bg-gradient-to-r from-zinc-950/90 via-zinc-950/60 to-transparent pointer-events-none" />

      <div
        className="absolute inset-0 opacity-[0.04] pointer-events-none"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M30 5 L55 17.5 L55 42.5 L30 55 L5 42.5 L5 17.5 Z' fill='none' stroke='%23f97316' stroke-width='0.5'/%3E%3C/svg%3E")`,
          backgroundSize: "40px 40px",
        }}
      />

      <div className="absolute inset-0 bg-gradient-to-br from-orange-500/5 via-transparent to-transparent pointer-events-none" />
      <div className="absolute left-0 top-8 bottom-8 w-0.5 bg-orange-500/40 rounded-full" />

      <div className="relative z-10 px-6 py-7">
        <div className="flex flex-col gap-5 max-w-md">
          <div className="flex items-center gap-3">
            <span className="text-[10px] font-bold text-orange-400 uppercase tracking-[0.2em]">
              Sync your riot account
            </span>
          </div>

          <div>
            <h3 className="text-xl font-bold text-white leading-tight">
              Track your stats automatically
            </h3>
            <p className="text-sm text-zinc-400 mt-2 leading-relaxed">
              Sign in with your Riot Games account to sync your match history, track live games, and get real-time performance analytics.
            </p>
          </div>

          <Link href="/login">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-orange-500 hover:bg-orange-400 text-zinc-900 font-black text-xs uppercase tracking-wider rounded-md transition-colors w-fit"
            >
              <span>Connect Riot Account</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </motion.button>
          </Link>
        </div>
      </div>
    </motion.div>
  );
}