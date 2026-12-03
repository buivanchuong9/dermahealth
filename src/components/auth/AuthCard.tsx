import { useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { requireBuildPortal } from "../../security/buildPortal";
import "./authGlass.css";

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
  children,
}: {
  wide?: boolean;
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
        className="auth-glass"
        style={{
          padding: "32px clamp(20px, 6vw, 36px) 28px",
          overflow: "hidden",
        }}
      >
        <motion.div
          initial={switched ? { opacity: 0, x: wide ? 60 : -60 } : false}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.45, ease: E_OUT, delay: 0.15 }}
        >
          {/* Chỉ cổng bệnh nhân có trang giới thiệu công khai ở "/" */}
          {requireBuildPortal() === "user" && (
            <Link to="/" style={{ display: "inline-block", marginBottom: 4, fontWeight: 600, color: "#1e5e9e" }}>
              ← Về trang chủ
            </Link>
          )}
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
