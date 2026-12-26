'use client';
import { motion, useReducedMotion } from "framer-motion";

export default function Loader({ overlay = true, compact = false, text = 'Cargando...' }) {
  const reduceMotion = useReducedMotion();
  return (
    <div role="status" aria-live="polite" aria-label={text}
      className={overlay ? 'fixed inset-0 flex flex-col gap-4 items-center justify-center bg-white/90 backdrop-blur-md z-50 text-slate-900'
        : `flex ${compact ? 'gap-2' : 'min-h-40 flex-col gap-4'} items-center justify-center text-slate-900`}>
      <motion.div
        aria-hidden="true"
        className={`${compact ? 'w-5 h-5 border-2' : 'w-12 h-12 border-4'} shrink-0 border-t-[#0077B6] border-[#ADE8F4] rounded-full`}
        animate={{ rotate: reduceMotion ? 0 : 360 }}
        transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
      />
      <span className={compact ? 'sr-only' : 'font-medium text-center'}>{text}</span>
    </div>
  );
}
