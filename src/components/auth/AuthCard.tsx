import { useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { motion } from "framer-motion";

const E_OUT = [0.22, 1, 0.36, 1] as const;
const NARROW = 420;
const WIDE = 760;

/**
 * Khung form kính mờ dùng chung cho đăng nhập / đăng ký.
 * Khi chuyển qua lại giữa hai trang (location.state.authSwitch), khung bắt đầu
 * từ bề rộng của trang trước rồi giãn ra / thu lại.
 */
export function AuthCard({
  wide = false,
  isDark = false,
  children,
}: {
  wide?: boolean;
  isDark?: boolean;
  children: ReactNode;
}) {
  const state = useLocation().state as { authSwitch?: boolean } | null;
  // Chốt lúc mount để hiệu ứng không chạy lại khi URL đổi
  const [switched] = useState(() => !!state?.authSwitch);
  const width = wide ? WIDE : NARROW;

  return (
    <motion.div
      initial={
        switched
          ? { maxWidth: wide ? NARROW : WIDE }
          : { maxWidth: width, opacity: 0, y: 28 }
      }
      animate={{ maxWidth: width, opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: E_OUT }}
      style={{
        width: "100%",
        margin: "auto",
        position: "relative",
        zIndex: 1,
      }}
    >
      <div
        style={{
          padding: "32px clamp(20px, 6vw, 36px) 28px",
          overflow: "hidden",
          background: isDark
            ? "rgba(22,33,54,0.65)"
            : "rgba(255,255,255,0.65)",
          backdropFilter: "blur(10px)",
          WebkitBackdropFilter: "blur(10px)",
          borderRadius: 24,
          border: isDark
            ? "1px solid rgba(147,180,225,0.2)"
            : "1px solid rgba(255,255,255,0.7)",
          boxShadow: "0 16px 48px rgba(7,30,53,0.22)",
          transition: "background 0.7s ease, border-color 0.7s ease",
        }}
      >
        <motion.div
          initial={switched ? { opacity: 0, x: wide ? 60 : -60 } : false}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.45, ease: E_OUT, delay: 0.15 }}
        >
          <img
            src="/logo-mark.png"
            alt="DermaHealth"
            style={{
              display: "block",
              width: 52,
              height: 52,
              borderRadius: 14,
              objectFit: "cover",
              margin: "0 auto 12px",
            }}
          />
          {children}
        </motion.div>
      </div>
    </motion.div>
  );
}
