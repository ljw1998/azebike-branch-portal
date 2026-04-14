import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, Form, Input, Button, Typography, message } from 'antd';
import { MailOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { authApi } from '../api/auth';
import { getErrorMessage } from '../utils/apiHelpers';
import logo from '../assets/az-ebike-logo.png';

const { Title, Text } = Typography;

export default function ForgotPasswordPage() {
  const [form] = Form.useForm();
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (values) => {
    setLoading(true);
    try {
      await authApi.forgotPassword(values.email);
      setSubmitted(true);
      message.success(t('auth.resetLinkSent'));
    } catch (error) {
      message.error(getErrorMessage(error, t('errors.generic')));
    } finally {
      setLoading(false);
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

        {!submitted ? (
          <Form form={form} layout="vertical" onFinish={handleSubmit}>
            <Form.Item
              name="email"
              rules={[
                { required: true, message: t('auth.emailRequired') },
                { type: 'email', message: t('auth.emailInvalid') },
              ]}
            >
              <Input prefix={<MailOutlined />} placeholder={t('auth.emailLabel')} size="large" />
            </Form.Item>

            <Form.Item>
              <Button type="primary" htmlType="submit" loading={loading} block size="large">
                {t('auth.sendResetLink')}
              </Button>
            </Form.Item>

            <div style={{ textAlign: 'center' }}>
              <Link to="/login">
                <Text type="secondary">{t('auth.backToLogin')}</Text>
              </Link>
            </div>
          </Form>
        ) : (
          <div style={{ textAlign: 'center' }}>
            <Text>{t('auth.resetLinkSent')}</Text>
            <div style={{ marginTop: 16 }}>
              <Link to="/login">
                <Button type="primary">{t('auth.backToLogin')}</Button>
              </Link>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
