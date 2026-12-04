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
import { useState } from "react";
import { registerAccount, REGISTRATION_MESSAGES } from "../api/registration";
import { ApiError } from "../api/http";
import { AuthBackground } from "../components/auth/AuthBackground";
import { AuthCard } from "../components/auth/AuthCard";

const { Title, Text } = Typography;


/* ─── Social Button ──────────────────────────────────── */
function SocialBtn({ label, icon }: { label: string; icon: React.ReactNode }) {
  return (
    <button
      type="button"
      className="auth-social"
      style={{
        flex: 1,
        height: 40,
        borderRadius: 8,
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
    </button>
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
          <div
            key={i}
            style={{ flex: 1, height: 3, borderRadius: 2, background: i <= strength ? colors[strength] : "rgba(0,0,0,0.08)" }}
          />
        ))}
      </div>
      <span
        style={{ fontSize: 11, color: colors[strength], fontWeight: 600 }}
      >
        {labels[strength]}
      </span>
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
  address?: string;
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
        email: values.email.trim(),
        password: values.password,
        displayName: values.fullname.trim(),
        dob: values.dob.format("YYYY-MM-DD"),
        gender: values.gender,
        phone: values.phone.trim(),
        address: values.address?.trim() || undefined,
      });
      window.location.assign("/app/clinic");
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
      className="auth-register"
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
        <div
        >
          <div style={{ textAlign: "center", marginBottom: 14 }}>
            <Title
              level={3}
              style={{
                marginBottom: 4,
                color: "#14263a",
                fontWeight: 600,
              }}
            >
              Tạo tài khoản
            </Title>
            <Text style={{ fontSize: 13.5, color: "#374151" }}>
              Bắt đầu hành trình chăm sóc làn da của bạn.
            </Text>
          </div>
        </div>

        {/* Form */}
        <Form<RegisterFormValues>
          layout="vertical"
          onFinish={handleRegister}
        >
          <div>
            {error && (
              <div>
                <Alert
                  type="error"
                  message={error}
                  showIcon
                  style={{ marginBottom: 16, borderRadius: 12 }}
                />
              </div>
            )}

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                columnGap: 16,
              }}
            >
              <div>
                <Form.Item
                  label="Họ và tên"
                  name="fullname"
                  rules={[
                    { required: true, whitespace: true, message: "Vui lòng nhập họ tên!" },
                    { min: 2, max: 120, transform: (v?: string) => v?.trim(), message: "Họ tên từ 2 đến 120 ký tự!" },
                  ]}
                >
                  <Input
                    size="large"
                    placeholder="Nguyễn Văn A"
                    style={{
                      borderRadius: 8,
                      padding: "7px 14px",
                      fontSize: 14,
                      background: "rgba(248,250,255,0.9)",
                      border: "1.5px solid rgba(16,34,90,0.11)",
                      transition: "all 0.25s ease",
                    }}
                  />
                </Form.Item>
              </div>

              <div>
                <Form.Item
                  label="Email"
                  name="email"
                  rules={[
                    {
                      required: true,
                      type: "email",
                      message: "Vui lòng nhập email hợp lệ!",
                    },
                    { max: 254, message: "Email tối đa 254 ký tự!" },
                  ]}
                >
                  <Input
                    size="large"
                    placeholder="example@gmail.com"
                    style={{
                      borderRadius: 8,
                      padding: "7px 14px",
                      fontSize: 14,
                      background: "rgba(248,250,255,0.9)",
                      border: "1.5px solid rgba(16,34,90,0.11)",
                      transition: "all 0.25s ease",
                    }}
                  />
                </Form.Item>
              </div>

              <div>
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
                    disabledDate={(date) => date.isAfter(new Date())}
                    style={{ width: "100%" }}
                  />
                </Form.Item>
              </div>
              <div>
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
              </div>
              <div>
                <Form.Item
                  label="Số điện thoại"
                  name="phone"
                  rules={[
                    {
                      required: true,
                      message: "Vui lòng nhập số điện thoại!",
                    },
                    {
                      pattern: /^\s*\+?[0-9][0-9 .-]{7,18}[0-9]\s*$/,
                      message: "Số điện thoại không hợp lệ!",
                    },
                  ]}
                >
                  <Input size="large" />
                </Form.Item>
              </div>
              <div>
                <Form.Item label="Địa chỉ (không bắt buộc)" name="address">
                  <Input size="large" maxLength={500} />
                </Form.Item>
              </div>
              <div>
                <Form.Item
                  label="Mật khẩu"
                  name="password"
                  rules={[
                    { required: true, message: "Vui lòng tạo mật khẩu!" },
                    {
                      min: 12,
                      message: "Mật khẩu phải có ít nhất 12 ký tự!",
                    },
                    { max: 128, message: "Mật khẩu tối đa 128 ký tự!" },
                  ]}
                >
                  <Input.Password
                    size="large"
                    placeholder="Tối thiểu 12 ký tự"
                    onChange={(e) => setPassword(e.target.value)}
                    style={{
                      borderRadius: 8,
                      padding: "7px 14px",
                      fontSize: 14,
                      background: "rgba(248,250,255,0.9)",
                      border: "1.5px solid rgba(16,34,90,0.11)",
                      transition: "all 0.25s ease",
                    }}
                  />
                </Form.Item>
                <PasswordStrength value={password} />
              </div>
            </div>

            {/* Submit with ripple */}
            <div>
              <Button
                    type="primary"
                    htmlType="submit"
                    block
                    size="large"
                    loading={loading}
                    style={{
                      height: 44,
                      borderRadius: 8,
                      fontWeight: 600,
                      letterSpacing: "0.02em",
                      background: "#174d8a",
                      border: "none",
                      fontSize: 15,
                      marginTop: 4,
                    }}
                  >
                    Đăng ký tài khoản
                  </Button>
            </div>
          </div>
        </Form>

        {/* Divider */}
        <div
          style={{ transformOrigin: "center" }}
        >
          <Divider
            plain
            style={{ fontSize: 12, color: "#4b5563", margin: "10px 0" }}
          >
            Hoặc đăng ký bằng
          </Divider>
        </div>

        {/* Social buttons — scale only, no y-lift */}
        <div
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
        </div>

        {/* Login link */}
        <div
        >
          <Text
            style={{
              color: "#374151",
              display: "block",
              textAlign: "center",
              marginTop: 10,
              fontSize: 13.5,
            }}
          >
            Đã có tài khoản?{" "}
            <a
              href="/login"
              style={{ color: "#1a5494", fontWeight: 600 }}
              onClick={(e) => {
                e.preventDefault();
                nav("/login", { state: { authSwitch: true } });
              }}
            >
              Đăng nhập →
            </a>
          </Text>
        </div>
      </AuthCard>
    </div>
  );
}
