import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Form, Input, Button, Typography, message } from 'antd';
import { LockOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import logo from '../assets/az-ebike-logo.png';

const { Title, Text } = Typography;

export default function ChangePasswordPage() {
  const [form] = Form.useForm();
  const { t } = useTranslation();
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const { user, forceChangePassword } = useAuth();

  const handleSubmit = async (values) => {
    setSubmitting(true);
    const result = await forceChangePassword(values.newPassword);
    setSubmitting(false);

    if (result.success) {
      message.success(t('auth.passwordChanged'));
      navigate('/dashboard', { replace: true });
    } else {
      message.error(result.error || t('auth.changePasswordFailed'));
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        background: '#f0f2f5',
      }}
    >
      <Card style={{ width: 400, boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <img src={logo} alt="AZ E-Bike" style={{ height: 64, marginBottom: 12 }} />
          <Title level={4} style={{ margin: 0 }}>
            {t('header.branchPortal')}
          </Title>
          <Text type="secondary">{t('auth.signInSubtitle')}</Text>
        </div>

        {user?.mustChangePassword && (
          <div style={{ textAlign: 'center', marginBottom: 16 }}>
            <Text type="secondary">{t('auth.mustChangePassword')}</Text>
          </div>
        )}

        <Form form={form} layout="vertical" onFinish={handleSubmit}>
          <Form.Item
            name="newPassword"
            label={t('auth.newPasswordLabel')}
            rules={[
              { required: true, message: t('auth.newPasswordRequired') },
              { min: 8, message: t('auth.passwordMinLength') },
            ]}
          >
            <Input.Password prefix={<LockOutlined />} placeholder={t('auth.newPasswordPlaceholder')} size="large" />
          </Form.Item>

          <Form.Item
            name="confirmPassword"
            label={t('auth.confirmPasswordLabel')}
            dependencies={['newPassword']}
            rules={[
              { required: true, message: t('auth.confirmPasswordRequired') },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('newPassword') === value) {
                    return Promise.resolve();
                  }
                  return Promise.reject(new Error(t('auth.passwordsDoNotMatch')));
                },
              }),
            ]}
          >
            <Input.Password prefix={<LockOutlined />} placeholder={t('auth.confirmPasswordPlaceholder')} size="large" />
          </Form.Item>

          <Form.Item>
            <Button type="primary" htmlType="submit" loading={submitting} block size="large">
              {t('auth.changePassword')}
            </Button>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
}
