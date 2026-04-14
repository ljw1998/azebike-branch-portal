import { useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { Card, Form, Input, Button, Typography, message } from 'antd';
import { LockOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { authApi } from '../api/auth';
import { getErrorMessage } from '../utils/apiHelpers';
import logo from '../assets/az-ebike-logo.png';

const { Title, Text } = Typography;

export default function ResetPasswordPage() {
  const [form] = Form.useForm();
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');

  const handleSubmit = async (values) => {
    if (!token) {
      message.error(t('errors.generic'));
      return;
    }

    setLoading(true);
    try {
      await authApi.resetPassword(token, values.newPassword);
      message.success(t('auth.resetSuccess'));
      navigate('/login', { replace: true });
    } catch (error) {
      message.error(getErrorMessage(error, t('errors.generic')));
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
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
        <Card style={{ width: 400, textAlign: 'center', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
          <div style={{ marginBottom: 16 }}>
            <img src={logo} alt="AZ E-Bike" style={{ height: 64, marginBottom: 12 }} />
            <Title level={4} style={{ margin: 0 }}>
              {t('header.branchPortal')}
            </Title>
            <Text type="secondary">{t('auth.signInSubtitle')}</Text>
          </div>
          <Text>{t('errors.generic')}</Text>
          <div style={{ marginTop: 16 }}>
            <Link to="/login">
              <Button type="primary">{t('auth.backToLogin')}</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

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
            <Button type="primary" htmlType="submit" loading={loading} block size="large">
              {t('auth.resetPassword')}
            </Button>
          </Form.Item>

          <div style={{ textAlign: 'center' }}>
            <Link to="/login">
              <Text type="secondary">{t('auth.backToLogin')}</Text>
            </Link>
          </div>
        </Form>
      </Card>
    </div>
  );
}
