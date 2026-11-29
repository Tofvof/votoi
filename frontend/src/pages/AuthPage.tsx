import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import AccountLayout from '../components/ui/AccountLayout';
import Button from '../components/ui/Button';
import { FormField, TextInput } from '../components/ui/FormField';
import StatusMessage from '../components/ui/StatusMessage';

export default function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const isRegister = mode === 'register';

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      if (isRegister) await auth.register(name.trim(), email.trim(), password, 'vi');
      else await auth.login(email.trim(), password);
      navigate('/', { replace: true });
    } catch (reason) {
      const messages: Record<string, string> = {
        INVALID_CREDENTIALS: 'Email hoặc mật khẩu chưa đúng.',
        CONFLICT: 'Email này đã được đăng ký. Hãy đăng nhập để tiếp tục.',
        VALIDATION_ERROR: 'Vui lòng kiểm tra lại thông tin vừa nhập.',
      };
      setError(reason instanceof ApiError ? messages[reason.code] ?? reason.message : 'Chưa kết nối được với máy chủ. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  return <AccountLayout title={isRegister ? 'Tạo tài khoản' : 'Chào bạn trở lại!'} description={isRegister ? 'Lưu từ vựng và theo dõi tiến độ học tiếng Anh, tiếng Trung của bạn.' : 'Đăng nhập để tiếp tục buổi học trên VOTOI.'}>
    {!isRegister && location.state?.resetComplete && <StatusMessage tone="success">Đã đổi mật khẩu. Bạn có thể đăng nhập bằng mật khẩu mới.</StatusMessage>}
    <form className="account-fields" onSubmit={submit}>
      {isRegister && <FormField label="Tên của bạn"><TextInput autoComplete="name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} /></FormField>}
      <FormField label="Email"><TextInput type="email" autoComplete="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} /></FormField>
      <div className="account-password">
        <label htmlFor="votoi-password">Mật khẩu</label>
        <div className="password-control">
          <TextInput id="votoi-password" type={visible ? 'text' : 'password'} autoComplete={isRegister ? 'new-password' : 'current-password'} required minLength={isRegister ? 10 : 1} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={18}/> : <Eye size={18}/>}</button>
        </div>
        {isRegister && <small>Dùng ít nhất 10 ký tự.</small>}
      </div>
      {!isRegister && import.meta.env.VITE_PASSWORD_RECOVERY_ENABLED === 'true' && <Link className="account-recover" to="/forgot-password">Quên mật khẩu?</Link>}
      {error && <StatusMessage tone="error">{error}</StatusMessage>}
      <Button loading={submitting} type="submit">{isRegister ? 'Tạo tài khoản' : 'Đăng nhập'} <ArrowRight size={16}/></Button>
    </form>
    <p className="account-footer">{isRegister ? 'Đã có tài khoản?' : 'Bạn mới đến VOTOI?'} <Link to={isRegister ? '/login' : '/register'}>{isRegister ? 'Đăng nhập' : 'Đăng ký miễn phí'}</Link></p>
  </AccountLayout>;
}
