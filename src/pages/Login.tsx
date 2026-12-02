import { useNavigate } from "react-router-dom";
import {
  Form,
  Input,
  Button,
  Checkbox,
  Divider,
  Typography,
  Alert,
  Modal,
} from "antd";
import { ArrowRight } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useRef, useState } from "react";
import { forgotPassword, login } from "../api/auth";
import { loginErrorMessage } from "../api/apiErrors";
import { ApiError } from "../api/http";
import { AuthBackground } from "../components/auth/AuthBackground";
import { AuthCard } from "../components/auth/AuthCard";

const { Title, Text } = Typography;

interface LoginFormValues {
  email: string;
  password: string;
  remember?: boolean;
}

interface ForgotPasswordFormValues {
  email: string;
}

/* ─── Easing ─────────────────────────────────────────── */
const E_OUT = [0.22, 1, 0.36, 1] as const;

/* ─── Variants ───────────────────────────────────────── */
const stagger = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1, delayChildren: 0.2 },
  },
};
const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.45, ease: E_OUT } },
};

/* ─── Ripple on click ────────────────────────────────── */
function RippleButton({
  onClick,
  children,
  style,
}: {
  onClick?: () => void;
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
    onClick?.();
  };

  return (
    <div
      ref={ref}
      onClick={addRipple}
      style={{
        position: "relative",
        overflow: "hidden",
        borderRadius: 16,
        cursor: "pointer",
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

/* ─── Social Button (no y-lift, just shadow + scale) ─── */
function SocialBtn({
  label,
  icon,
}: {
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <motion.button
      className="auth-social"
      whileHover={{ scale: 1.035, boxShadow: "0 6px 22px rgba(16,34,90,0.13)" }}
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

/* ─── Main ───────────────────────────────────────────── */
export default function Login() {
  const nav = useNavigate();
  const sessionExpired =
    new URLSearchParams(window.location.search).get("reason") ===
    "session-expired";
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotResult, setForgotResult] = useState<string | null>(null);
  const [forgotError, setForgotError] = useState<string | null>(null);

  const handleLogin = async (values: LoginFormValues) => {
    setError(null);
    setLoading(true);
    try {
      await login({
        email: values.email,
        password: values.password,
        rememberMe: values.remember,
      });
      let returnTo = "/app/dashboard";
      try {
        const stored = sessionStorage.getItem("dermahealth:returnTo");
        if (stored?.startsWith("/app/")) returnTo = stored;
        sessionStorage.removeItem("dermahealth:returnTo");
      } catch {
        // Fall back to the dashboard when session storage is unavailable.
      }
      window.location.assign(returnTo);
    } catch (err) {
      setError(loginErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async ({
    email,
  }: ForgotPasswordFormValues) => {
    setForgotLoading(true);
    setForgotError(null);
    try {
      // The backend deliberately never reveals whether the email matched an
      // account (avoids leaking which emails are registered) — its response
      // body carries no user-facing text, so the message shown here must
      // always be this fixed string, never something derived from the
      // response itself.
      await forgotPassword({ email });
      setForgotResult(
        "Nếu email tồn tại, hướng dẫn đặt lại mật khẩu đã được gửi.",
      );
    } catch (err) {
      setForgotError(
        err instanceof ApiError
          ? err.message
          : "Không thể gửi yêu cầu. Vui lòng thử lại.",
      );
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        height: "100dvh",
        width: "100vw",
        padding: 16,
        overflowY: "auto",
        fontFamily: "var(--font-system)",
      }}
    >
      <AuthBackground />
      <Modal
        title="Quên mật khẩu"
        open={forgotOpen}
        footer={null}
        destroyOnHidden
        onCancel={() => {
          setForgotOpen(false);
          setForgotResult(null);
          setForgotError(null);
        }}
      >
        {forgotResult ? (
          <Alert
            type="success"
            showIcon
            message={forgotResult}
          />
        ) : (
          <Form<ForgotPasswordFormValues>
            layout="vertical"
            onFinish={handleForgotPassword}
          >
            {forgotError && (
              <Alert
                type="error"
                showIcon
                message={forgotError}
                style={{
                  marginBottom: 16,
                }}
              />
            )}
            <Form.Item
              label={
                <span>
                  Email tài khoản
                </span>
              }
              name="email"
              rules={[
                { required: true, message: "Vui lòng nhập email!" },
                { type: "email", message: "Email không hợp lệ!" },
              ]}
            >
              <Input
                size="large"
                placeholder="user@dermahealth.vn"
              />
            </Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              loading={forgotLoading}
              block
            >
              Gửi hướng dẫn đặt lại mật khẩu
            </Button>
          </Form>
        )}
      </Modal>

      {/* ── Form đăng nhập ở giữa trang ── */}
      <AuthCard>
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.28, duration: 0.5, ease: E_OUT }}
        >
          <div style={{ textAlign: "center", marginBottom: 26 }}>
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
              Đăng nhập
            </Title>
            <Text
              type="secondary"
              style={{
                fontSize: 13.5,
                color: "#374151",
              }}
            >
              Chào mừng trở lại! Vui lòng nhập thông tin của bạn.
            </Text>
          </div>
        </motion.div>

        {/* Form */}
        <Form<LoginFormValues>
          layout="vertical"
          onFinish={handleLogin}
          initialValues={{ remember: true }}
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
            {sessionExpired && !error && (
              <motion.div variants={fadeUp}>
                <Alert
                  type="info"
                  message="Phiên đăng nhập đã hết hạn"
                  description="Vui lòng đăng nhập lại. Sau đó hệ thống sẽ đưa bạn về màn hình đang làm việc."
                  showIcon
                  style={{ marginBottom: 16, borderRadius: 12 }}
                />
              </motion.div>
            )}

            <motion.div variants={fadeUp}>
              <Form.Item
                label={
                  <span>
                    Email
                  </span>
                }
                name="email"
                rules={[
                  { required: true, message: "Vui lòng nhập Email!" },
                  { type: "email", message: "Email không hợp lệ!" },
                ]}
              >
                <Input
                  size="large"
                  placeholder="email@example.com"
                  style={{
                    borderRadius: 13,
                    padding: "11px 14px",
                    fontSize: 14,
                    background: "rgba(248,250,255,0.9)",
                    border: "1.5px solid rgba(16,34,90,0.11)",
                  }}
                />
              </Form.Item>
            </motion.div>

            <motion.div variants={fadeUp}>
              <Form.Item
                label={
                  <span>
                    Mật khẩu
                  </span>
                }
                name="password"
                rules={[
                  { required: true, message: "Vui lòng nhập mật khẩu!" },
                ]}
              >
                <Input.Password
                  size="large"
                  placeholder="••••••••"
                  style={{
                    borderRadius: 13,
                    padding: "11px 14px",
                    fontSize: 14,
                    background: "rgba(248,250,255,0.9)",
                    border: "1.5px solid rgba(16,34,90,0.11)",
                  }}
                />
              </Form.Item>
            </motion.div>

            <motion.div
              variants={fadeUp}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 18,
              }}
            >
              <Form.Item name="remember" valuePropName="checked" noStyle>
                <Checkbox
                  style={{
                    fontSize: 13,
                  }}
                >
                  Ghi nhớ đăng nhập
                </Checkbox>
              </Form.Item>
              <motion.a
                href="#"
                style={{
                  color: "#1a5494",
                  fontWeight: 600,
                  fontSize: 13,
                }}
                whileHover={{ color: "#5da9ea" }}
                onClick={(e) => {
                  e.preventDefault();
                  setForgotOpen(true);
                }}
              >
                Quên mật khẩu?
              </motion.a>
            </motion.div>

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
                    icon={<ArrowRight size={16} />}
                    iconPosition="end"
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
                    }}
                  >
                    Đăng nhập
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
          transition={{ duration: 0.5, ease: E_OUT, delay: 0.58 }}
          style={{ transformOrigin: "center" }}
        >
          <Divider
            plain
            style={{
              fontSize: 12,
              color: "#4b5563",
              margin: "20px 0",
            }}
          >
            Hoặc tiếp tục với
          </Divider>
        </motion.div>

        {/* Social buttons — no y-lift, just scale + shadow */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.65, duration: 0.45, ease: E_OUT }}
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
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="#000000"
              >
                <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.37c.67-.82 1.13-1.96.99-3.11-.97.04-2.15.65-2.85 1.46-.62.72-1.16 1.88-1.01 3 .1.01 2.2-.68 2.87-1.35z" />
              </svg>
            }
          />
        </motion.div>

        {/* Register link */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8, duration: 0.4 }}
        >
          <Text
            type="secondary"
            style={{
              display: "block",
              textAlign: "center",
              marginTop: 22,
              fontSize: 13.5,
              color: "#374151",
            }}
          >
            Chưa có tài khoản?{" "}
            <motion.a
              href="/register"
              style={{
                color: "#1a5494",
                fontWeight: 700,
              }}
              whileHover={{ color: "#5da9ea" }}
              onClick={(e) => {
                e.preventDefault();
                nav("/register", { state: { authSwitch: true } });
              }}
            >
              Đăng ký ngay →
            </motion.a>
          </Text>
        </motion.div>
      </AuthCard>
    </div>
  );
}
