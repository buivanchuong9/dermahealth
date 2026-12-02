import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Button, Card, Form, Input, Typography } from 'antd';
import { ApiError } from '../api/http';

const { Title, Text } = Typography;
const MIN_PASSWORD_LENGTH = 12;

interface Props {
  title: string;
  description: string;
  submitLabel: string;
  successMessage: string;
  invalidLinkMessage: string;
  onSubmit: (token: string, password: string) => Promise<void>;
}

/** Shared "set a password from an emailed one-time link" screen. The token lives only in
 * the URL query and is passed straight to the API; it is never stored anywhere. */
export default function TokenPasswordPage({ title, description, submitLabel, successMessage, invalidLinkMessage, onSubmit }: Props) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') ?? '';
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async ({ password }: { password: string }) => {
    setLoading(true);
    setError(null);
    try {
      await onSubmit(token, password);
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError && err.status !== 429 && err.status !== 400 ? invalidLinkMessage : err instanceof ApiError ? err.message : invalidLinkMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <Card style={{ width: 'min(440px, 100%)' }}>
        <Title level={3} style={{ marginTop: 0 }}>{title}</Title>
        {!token ? (
          <Alert type="error" showIcon message={invalidLinkMessage} />
        ) : done ? (
          <>
            <Alert type="success" showIcon message={successMessage} />
            <Button type="primary" block style={{ marginTop: 16 }} onClick={() => navigate('/login', { replace: true })}>
              Đến trang đăng nhập
            </Button>
          </>
        ) : (
          <Form layout="vertical" onFinish={submit} disabled={loading}>
            <Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>{description}</Text>
            {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
            <Form.Item
              name="password"
              label="Mật khẩu mới"
              rules={[{ required: true, message: 'Vui lòng nhập mật khẩu.' }, { min: MIN_PASSWORD_LENGTH, message: `Mật khẩu phải có ít nhất ${MIN_PASSWORD_LENGTH} ký tự.` }]}
            >
              <Input.Password autoComplete="new-password" />
            </Form.Item>
            <Form.Item
              name="confirm"
              label="Nhập lại mật khẩu"
              dependencies={['password']}
              rules={[
                { required: true, message: 'Vui lòng nhập lại mật khẩu.' },
                ({ getFieldValue }) => ({
                  validator: (_, value) => (!value || getFieldValue('password') === value ? Promise.resolve() : Promise.reject(new Error('Mật khẩu nhập lại không khớp.'))),
                }),
              ]}
            >
              <Input.Password autoComplete="new-password" />
            </Form.Item>
            <Button type="primary" htmlType="submit" block loading={loading}>{submitLabel}</Button>
          </Form>
        )}
      </Card>
    </div>
  );
}
