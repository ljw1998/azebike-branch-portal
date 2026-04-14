import { useNavigate } from 'react-router-dom';
import { Result, Button } from 'antd';
import { useAuth } from '../../context/AuthContext';
import { hasAnyPermission } from '../../utils/permissions';

export default function PermissionRoute({ permissions, children }) {
  const { user } = useAuth();
  const navigate = useNavigate();

  if (!permissions || permissions.length === 0) {
    return children;
  }

  if (hasAnyPermission(user, permissions)) {
    return children;
  }

  return (
    <div style={{ padding: 24 }}>
      <Result
        status="403"
        title="Access Denied"
        subTitle="You do not have permission to access this page."
        extra={
          <Button type="primary" onClick={() => navigate('/dashboard')}>
            Back to Dashboard
          </Button>
        }
      />
    </div>
  );
}
