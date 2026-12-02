import { useNavigate } from "react-router-dom";
import {
  Form,
  Input,
  Button,
  DatePicker,
  Divider,
  Select,
  Typography,
  Alert,
} from "antd";
import type { Dayjs } from "dayjs";
import { motion, AnimatePresence } from "framer-motion";
import { useRef, useState } from "react";
import { registerAccount, REGISTRATION_MESSAGES } from "../api/registration";
import { ApiError } from "../api/http";
import { AuthBackground } from "../components/auth/AuthBackground";
import { AuthCard } from "../components/auth/AuthCard";

const { Title, Text } = Typography;


/* ─── Easing ─────────────────────────────────────────── */
const E_OUT = [0.22, 1, 0.36, 1] as const;

/* ─── Variants ───────────────────────────────────────── */
const stagger = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.12, delayChildren: 0.2 },
  },
};
const fadeUp = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.48, ease: E_OUT } },
};


/* ─── Ripple ─────────────────────────────────────────── */
function RippleButton({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
  const [ripples, setRipples] = useState<
    { id: number; x: number; y: number }[]
  >([]);
  const ref = useRef<HTMLDivElement>(null);

  const addRipple = (e: React.MouseEvent) => {
    const rect = ref.current!.getBoundingClientRect();
    const id = Date.now();
    setRipples((r) => [
      ...r,
      { id, x: e.clientX - rect.left, y: e.clientY - rect.top },
    ]);
    setTimeout(() => setRipples((r) => r.filter((x) => x.id !== id)), 600);
  };

  return (
    <div
      ref={ref}
      onClick={addRipple}
      style={{
        position: "relative",
        overflow: "hidden",
        borderRadius: 14,
        ...style,
      }}
    >
      {children}
      <AnimatePresence>
        {ripples.map((r) => (
          <motion.span
            key={r.id}
            initial={{ scale: 0, opacity: 0.4 }}
            animate={{ scale: 6, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.58, ease: "easeOut" }}
            style={{
              position: "absolute",
              left: r.x,
              top: r.y,
              width: 40,
              height: 40,
              borderRadius: "50%",
              background: "rgba(255,255,255,0.55)",
              transform: "translate(-50%,-50%)",
              pointerEvents: "none",
            }}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}

/* ─── Social Button ──────────────────────────────────── */
function SocialBtn({ label, icon }: { label: string; icon: React.ReactNode }) {
  return (
    <motion.button
      className="auth-social"
      whileHover={{ scale: 1.035, boxShadow: "0 6px 20px rgba(16,34,90,0.13)" }}
      whileTap={{ scale: 0.96 }}
      transition={{ duration: 0.18 }}
      style={{
        flex: 1,
        height: 50,
        borderRadius: 14,
        background: "rgba(255,255,255,0.92)",
        border: "1.5px solid rgba(16,34,90,0.10)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 9,
        fontWeight: 600,
        fontSize: 14,
        color: "#1a1a2e",
        cursor: "pointer",
        boxShadow: "0 2px 8px rgba(16,34,90,0.06)",
      }}
    >
      {icon} {label}
    </motion.button>
  );
}

/* ─── Password strength indicator ───────────────────── */
function PasswordStrength({ value }: { value: string }) {
  const len = value.length;
  const strength = len === 0 ? 0 : len < 6 ? 1 : len < 10 ? 2 : 3;
  const colors = ["transparent", "#ef4444", "#f59e0b", "#22c55e"];
  const labels = ["", "Yếu", "Trung bình", "Mạnh"];

  if (len === 0) return null;
  return (
    <div style={{ marginTop: -8, marginBottom: 12 }}>
      <div style={{ display: "flex", gap: 5, marginBottom: 4 }}>
        {[1, 2, 3].map((i) => (
          <motion.div
            key={i}
            animate={{
              background: i <= strength ? colors[strength] : "rgba(0,0,0,0.08)",
            }}
            transition={{ duration: 0.3 }}
            style={{ flex: 1, height: 3, borderRadius: 2 }}
          />
        ))}
      </div>
      <motion.span
        key={strength}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        style={{ fontSize: 11, color: colors[strength], fontWeight: 600 }}
      >
        {labels[strength]}
      </motion.span>
    </div>
  );
}

/* ─── Main ───────────────────────────────────────────── */
interface RegisterFormValues {
  fullname: string;
  email: string;
  password: string;
  dob: Dayjs;
  gender: "male" | "female" | "other";
  phone: string;
}

export default function Register() {
  const nav = useNavigate();
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRegister = async (values: RegisterFormValues) => {
    setError(null);
    setLoading(true);
    try {
      await registerAccount({
        email: values.email,
        password: values.password,
        displayName: values.fullname,
        dob: values.dob.format("YYYY-MM-DD"),
        gender: values.gender,
        phone: values.phone,
      });
      window.location.assign("/app/dashboard");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : REGISTRATION_MESSAGES.genericError,
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        display: "flex",
        height: "100dvh",
        width: "100vw",
        padding: 16,
        overflowX: "hidden",
        overflowY: "auto",
        fontFamily: "var(--font-system)",
      }}
    >
      <AuthBackground />
      <AuthCard wide>
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.28, duration: 0.5, ease: E_OUT }}
        >
          <div style={{ textAlign: "center", marginBottom: 24 }}>
            <Title
              level={3}
              style={{
                marginBottom: 4,
                background: "linear-gradient(135deg, #071e35, #1a5494)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                fontWeight: 800,
              }}
            >
              Tạo tài khoản
            </Title>
            <Text style={{ fontSize: 13.5, color: "#374151" }}>
              Bắt đầu hành trình chăm sóc làn da của bạn.
            </Text>
          </div>
        </motion.div>

        {/* Form */}
        <Form<RegisterFormValues>
          layout="vertical"
          onFinish={handleRegister}
        >
          <motion.div variants={stagger} initial="hidden" animate="visible">
            {error && (
              <motion.div variants={fadeUp}>
                <Alert
                  type="error"
                  message={error}
                  showIcon
                  style={{ marginBottom: 16, borderRadius: 12 }}
                />
              </motion.div>
            )}

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                columnGap: 16,
              }}
            >
              <motion.div variants={fadeUp}>
                <Form.Item
                  label="Họ và tên"
                  name="fullname"
                  rules={[
                    { required: true, message: "Vui lòng nhập họ tên!" },
                  ]}
                >
                  <Input
                    size="large"
                    placeholder="Nguyễn Văn A"
                    style={{
                      borderRadius: 13,
                      padding: "11px 14px",
                      fontSize: 14,
                      background: "rgba(248,250,255,0.9)",
                      border: "1.5px solid rgba(16,34,90,0.11)",
                      transition: "all 0.25s ease",
                    }}
                  />
                </Form.Item>
              </motion.div>

              <motion.div variants={fadeUp}>
                <Form.Item
                  label="Email"
                  name="email"
                  rules={[
                    {
                      required: true,
                      type: "email",
                      message: "Vui lòng nhập email hợp lệ!",
                    },
                  ]}
                >
                  <Input
                    size="large"
                    placeholder="example@gmail.com"
                    style={{
                      borderRadius: 13,
                      padding: "11px 14px",
                      fontSize: 14,
                      background: "rgba(248,250,255,0.9)",
                      border: "1.5px solid rgba(16,34,90,0.11)",
                      transition: "all 0.25s ease",
                    }}
                  />
                </Form.Item>
              </motion.div>

              <motion.div variants={fadeUp}>
                <Form.Item
                  label="Ngày sinh"
                  name="dob"
                  rules={[
                    { required: true, message: "Vui lòng chọn ngày sinh!" },
                  ]}
                >
                  <DatePicker
                    size="large"
                    format="DD/MM/YYYY"
                    style={{ width: "100%" }}
                  />
                </Form.Item>
              </motion.div>
              <motion.div variants={fadeUp}>
                <Form.Item
                  label="Giới tính"
                  name="gender"
                  rules={[
                    { required: true, message: "Vui lòng chọn giới tính!" },
                  ]}
                >
                  <Select
                    size="large"
                    options={[
                      { value: "male", label: "Nam" },
                      { value: "female", label: "Nữ" },
                      { value: "other", label: "Khác" },
                    ]}
                  />
                </Form.Item>
              </motion.div>
              <motion.div variants={fadeUp}>
                <Form.Item
                  label="Số điện thoại"
                  name="phone"
                  rules={[
                    {
                      required: true,
                      message: "Vui lòng nhập số điện thoại!",
                    },
                  ]}
                >
                  <Input size="large" />
                </Form.Item>
              </motion.div>
              <motion.div variants={fadeUp}>
                <Form.Item
                  label="Mật khẩu"
                  name="password"
                  rules={[
                    { required: true, message: "Vui lòng tạo mật khẩu!" },
                    {
                      min: 12,
                      message: "Mật khẩu phải có ít nhất 12 ký tự!",
                    },
                  ]}
                >
                  <Input.Password
                    size="large"
                    placeholder="Tối thiểu 12 ký tự"
                    onChange={(e) => setPassword(e.target.value)}
                    style={{
                      borderRadius: 13,
                      padding: "11px 14px",
                      fontSize: 14,
                      background: "rgba(248,250,255,0.9)",
                      border: "1.5px solid rgba(16,34,90,0.11)",
                      transition: "all 0.25s ease",
                    }}
                  />
                </Form.Item>
                <PasswordStrength value={password} />
              </motion.div>
            </div>

            {/* Submit with ripple */}
            <motion.div variants={fadeUp}>
              <RippleButton>
                <motion.div
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  transition={{ duration: 0.16 }}
                >
                  <Button
                    type="primary"
                    htmlType="submit"
                    block
                    size="large"
                    loading={loading}
                    style={{
                      height: 52,
                      borderRadius: 14,
                      fontWeight: 700,
                      letterSpacing: "0.02em",
                      background:
                        "linear-gradient(135deg, #174d8a 0%, #071e35 100%)",
                      border: "none",
                      boxShadow: "0 4px 18px rgba(7,30,53,0.32)",
                      fontSize: 15,
                      marginTop: 4,
                    }}
                  >
                    Đăng ký tài khoản
                  </Button>
                </motion.div>
              </RippleButton>
            </motion.div>
          </motion.div>
        </Form>

        {/* Divider */}
        <motion.div
          initial={{ opacity: 0, scaleX: 0 }}
          animate={{ opacity: 1, scaleX: 1 }}
          transition={{ duration: 0.5, ease: E_OUT, delay: 0.62 }}
          style={{ transformOrigin: "center" }}
        >
          <Divider
            plain
            style={{ fontSize: 12, color: "#4b5563", margin: "18px 0" }}
          >
            Hoặc đăng ký bằng
          </Divider>
        </motion.div>

        {/* Social buttons — scale only, no y-lift */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.68, duration: 0.45, ease: E_OUT }}
          style={{ display: "flex", gap: 10 }}
        >
          <SocialBtn
            label="Google"
            icon={
              <svg width="18" height="18" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
            }
          />
          <SocialBtn
            label="Apple"
            icon={
              <img
                src="/logo_apple.png"
                alt="Apple"
                style={{ width: 18, height: 18, objectFit: "contain" }}
              />
            }
          />
        </motion.div>

        {/* Login link */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.82, duration: 0.4 }}
        >
          <Text
            style={{
              color: "#374151",
              display: "block",
              textAlign: "center",
              marginTop: 20,
              fontSize: 13.5,
            }}
          >
            Đã có tài khoản?{" "}
            <motion.a
              href="/login"
              style={{ color: "#1a5494", fontWeight: 700 }}
              whileHover={{ color: "#5da9ea" }}
              onClick={(e) => {
                e.preventDefault();
                nav("/login", { state: { authSwitch: true } });
              }}
            >
              Đăng nhập →
            </motion.a>
          </Text>
        </motion.div>
      </AuthCard>
    </div>
  );
}
