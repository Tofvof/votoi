import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest, ApiError } from '../api/client';
import AccountLayout from '../components/ui/AccountLayout';
import Button from '../components/ui/Button';
import { FormField, TextInput } from '../components/ui/FormField';
import StatusMessage from '../components/ui/StatusMessage';

export default function PasswordRecoveryPage({ reset = false }: { reset?: boolean }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError('');
    if (reset && password !== confirmation) {
      setError('Hai mật khẩu chưa khớp. Vui lòng nhập lại.');
      return;
    }
    setBusy(true);
    try {
      if (reset) {
        await apiRequest('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, newPassword: password }) });
        navigate('/login', { replace: true, state: { resetComplete: true } });
      } else {
        await apiRequest('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email: email.trim() }) });
        setSent(true);
      }
    } catch (reason) {
      setError(reason instanceof ApiError && reason.code === 'RESET_TOKEN_INVALID' ? 'Liên kết đã hết hạn hoặc đã được sử dụng.' : 'Chưa thể xử lý yêu cầu khôi phục mật khẩu. Vui lòng thử lại sau.');
    } finally { setBusy(false); }
  }

  return <AccountLayout backTo="/login" backLabel="Quay lại đăng nhập" title={reset ? 'Đặt mật khẩu mới' : 'Khôi phục mật khẩu'} description={reset ? 'Nhập mật khẩu mới cho tài khoản VOTOI của bạn.' : 'Nhập email đã đăng ký để nhận liên kết khôi phục.'}>
    {reset && !token ? <StatusMessage tone="error">Liên kết thiếu mã khôi phục. <Link to="/forgot-password" className="underline">Yêu cầu liên kết mới</Link></StatusMessage>
      : sent ? <StatusMessage tone="success">Nếu email này đã đăng ký, bạn sẽ nhận được liên kết đặt lại mật khẩu. Hãy kiểm tra cả thư mục thư rác.</StatusMessage>
      : <form onSubmit={submit} className="account-fields">
        {reset ? <>
          <FormField label="Mật khẩu mới" hint="Dùng ít nhất 10 ký tự."><TextInput type="password" autoComplete="new-password" required minLength={10} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} /></FormField>
          <FormField label="Xác nhận mật khẩu mới"><TextInput type="password" autoComplete="new-password" required minLength={10} maxLength={128} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} /></FormField>
        </> : <FormField label="Email"><TextInput type="email" required autoComplete="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)}/></FormField>}
        {error && <StatusMessage tone="error">{error}</StatusMessage>}
        <Button type="submit" loading={busy}>{reset ? 'Đổi mật khẩu' : 'Gửi liên kết'}</Button>
      </form>}
  </AccountLayout>;
}
