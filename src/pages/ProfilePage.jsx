import { useState, useEffect } from 'react';
import { Card, Form, Input, Button, message, Row, Col } from 'antd';
import { UserOutlined, LockOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';

export default function ProfilePage() {
  const { t } = useTranslation();
  const { user, updateProfile, changePassword, refreshUser } = useAuth();
  const [profileForm] = Form.useForm();
  const [passwordForm] = Form.useForm();
  const [profileLoading, setProfileLoading] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);

  useEffect(() => {
    if (user) {
      profileForm.setFieldsValue({
        full_name: user.fullName || '',
        email: user.email || '',
        phone: user.phone || '',
      });
    }
  }, [user, profileForm]);

  const handleProfileSubmit = async (values) => {
    setProfileLoading(true);
    const result = await updateProfile({ full_name: values.full_name, phone: values.phone });
    setProfileLoading(false);
    if (result.success) {
      message.success(t('profile.profileUpdated'));
      await refreshUser();
    } else {
      message.error(result.error || t('profile.profileUpdateFailed'));
    }
  };

  const handlePasswordSubmit = async (values) => {
    setPasswordLoading(true);
    const result = await changePassword(values.currentPassword, values.newPassword);
    setPasswordLoading(false);
    if (result.success) {
      message.success(t('auth.passwordChanged'));
      passwordForm.resetFields();
    } else {
      message.error(result.error || t('auth.changePasswordFailed'));
    }
  };

  return (
    <div>
      <h2 style={{ marginBottom: 24 }}>{t('profile.title')}</h2>

      <Row gutter={24}>
        <Col xs={24} lg={12}>
          <Card
            title={
              <span><UserOutlined style={{ marginRight: 8 }} />{t('profile.profileInformation')}</span>
            }
          >
            <Form
              form={profileForm}
              layout="vertical"
              onFinish={handleProfileSubmit}
            >
              <Form.Item
                name="full_name"
                label={t('profile.fullNameLabel')}
                rules={[{ required: true, message: t('profile.fullNameRequired') }]}
              >
                <Input placeholder={t('profile.fullNamePlaceholder')} />
              </Form.Item>

              <Form.Item
                name="email"
                label={t('common.email')}
              >
                <Input placeholder={t('profile.emailPlaceholder')} disabled />
              </Form.Item>

              <Form.Item
                name="phone"
                label={t('profile.phoneLabel')}
              >
                <Input placeholder={t('profile.phonePlaceholder')} />
              </Form.Item>

              <Form.Item style={{ marginBottom: 0 }}>
                <Button type="primary" htmlType="submit" loading={profileLoading}>
                  {t('profile.updateProfile')}
                </Button>
              </Form.Item>
            </Form>
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card
            title={
              <span><LockOutlined style={{ marginRight: 8 }} />{t('auth.changePassword')}</span>
            }
          >
            <Form
              form={passwordForm}
              layout="vertical"
              onFinish={handlePasswordSubmit}
            >
              <Form.Item
                name="currentPassword"
                label={t('auth.currentPasswordLabel')}
                rules={[{ required: true, message: t('auth.currentPasswordRequired') }]}
              >
                <Input.Password placeholder={t('auth.currentPasswordPlaceholder')} />
              </Form.Item>

              <Form.Item
                name="newPassword"
                label={t('auth.newPasswordLabel')}
                rules={[
                  { required: true, message: t('auth.newPasswordRequired') },
                  { min: 8, message: t('auth.passwordMinLength') },
                ]}
              >
                <Input.Password placeholder={t('auth.newPasswordPlaceholder')} />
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
                <Input.Password placeholder={t('auth.confirmPasswordPlaceholder')} />
              </Form.Item>

              <Form.Item style={{ marginBottom: 0 }}>
                <Button type="primary" htmlType="submit" loading={passwordLoading}>
                  {t('auth.changePassword')}
                </Button>
              </Form.Item>
            </Form>
          </Card>
        </Col>
      </Row>
    </div>
  );
}
