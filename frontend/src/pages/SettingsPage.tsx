import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Check, UploadCloud } from 'lucide-react';
import { useLearningStore } from '../data/LearningStore';
import { LEARNING_LANGUAGES } from '../data/languages';
import { useAuth } from '../auth/AuthContext';
import { apiRequest, ApiError } from '../api/client';
import { useNavigate } from 'react-router-dom';
import Button from '../components/ui/Button';
import PageHeader from '../components/ui/PageHeader';
import { FormField } from '../components/ui/FormField';
import SegmentedTabs from '../components/ui/SegmentedTabs';
import Dialog from '../components/ui/Dialog';
import StatusMessage from '../components/ui/StatusMessage';

type SettingsTab = 'profile' | 'learning' | 'security';
const tabs: {id: SettingsTab; label: string}[] = [
  {id:'learning', label:'Học tập'}, {id:'profile', label:'Hồ sơ'}, {id:'security', label:'Bảo mật'},
];

export default function SettingsPage({ initialTab = 'profile' }: { initialTab?: SettingsTab }) {
  const auth = useAuth();
  const store = useLearningStore();
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [saved, setSaved] = useState(false);
  useEffect(() => {setTab(initialTab); setSaved(false);}, [initialTab]);
  const save = () => setSaved(true);
  return (
    <div className="settings-workspace">
      <PageHeader title="Cài đặt" description={auth.user ? 'Quản lý tài khoản và mục tiêu học mỗi ngày.' : 'Các thay đổi được lưu trong trình duyệt của bạn.'}/>
      <SegmentedTabs label="Mục cài đặt" options={tabs.filter(({id})=>id !== 'security' || auth.user).map(({id,label})=>({value:id,label}))}
        value={tab} onChange={(value)=>{setTab(value);setSaved(false);}}/>
      <section className="settings-section" role="tabpanel" aria-label={tabs.find(({id})=>id===tab)?.label}>
        {tab === 'profile' && <ProfileSettings save={save}/>}
        {tab === 'learning' && <LearningSettings save={save}/>}
        {tab === 'security' && auth.user && <AccountSecurity/>}
        {saved && !store.storageNotice && <StatusMessage tone="success" className="mt-5 inline-flex items-center gap-2"><Check size={16}/>{auth.user ? 'Đã gửi thay đổi.' : 'Đã lưu trong trình duyệt.'}</StatusMessage>}
        {auth.user && store.localImportAvailable && store.localProgressCount > 0 && <LocalImportPanel/>}
      </section>
      <section className="settings-section">
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-slate-900">Nguồn từ điển và giấy phép</summary>
          <div className="mt-3 space-y-3 text-xs leading-5 text-slate-600">
            <p>Dữ liệu Trung–Việt được chọn lọc và định dạng lại từ Wiktionary tiếng Việt qua Wiktextract, theo CC BY-SA 4.0. Ví dụ giữ nguyên cách viết của nguồn. Bính âm, chữ phồn thể và cấp HSK 2.0 được đối chiếu với Complete HSK Vocabulary (Yanis Zafirópulos, MIT).</p>
            <p><a href="https://kaikki.org/viwiktionary/" className="text-blue-700 underline">Nguồn nghĩa tiếng Việt</a> · <a href="https://github.com/drkameleon/complete-hsk-vocabulary/tree/7ac65bf1a6387d35f1ade478906172a19311c7f9" className="text-blue-700 underline">Nguồn phiên âm và cấp HSK</a></p>
            <p>Dữ liệu Anh–Việt được điều chỉnh từ thichhoc-dict theo giấy phép CC BY-SA 4.0. VOTOI đã chọn lọc mục từ và bổ sung phân loại.</p>
            <blockquote className="border-l-2 border-border pl-3">
              <p>Dữ liệu từ điển: Từ điển Anh–Việt thichhoc.com (thichhoc-dict), giấy phép CC BY-SA 4.0.</p>
              <a className="text-blue-700 underline" href="https://github.com/thichhoc-org/thichhoc-dict">https://github.com/thichhoc-org/thichhoc-dict</a>
              <p>Nguồn gốc: WordNet 3.1 (Princeton), CMUdict (CMU), Wiktionary.</p>
              <p>[Đã chỉnh sửa dữ liệu.]</p>
            </blockquote>
            <p>Các danh sách NGSL, NGSL-GR, BSL, TSL và NAWL của Browne cùng cộng sự được cấp phép CC BY-SA 4.0. Bản dịch từ điển do máy tạo, chưa được người biên tập kiểm tra. Nguồn dữ liệu chưa ghi nhận nhà cung cấp bản dịch.</p>
            <p>WordNet 3.1 Copyright 2011 The Trustees of Princeton University. All rights reserved. CMUdict thuộc bản quyền Đại học Carnegie Mellon, theo giấy phép BSD 2-Clause. Wiktionary dùng giấy phép CC BY-SA.</p>
            <p>Nguồn gốc còn liệt kê wordfreq, LemmInflect và Hunspell en_US. Bản phân phối VOTOI loại trừ dữ liệu tần suất của wordfreq, các dạng biến tố được tạo tự động và danh sách kiểm tra chính tả.</p>
            <p>Dữ liệu từ vựng điều chỉnh tiếp tục áp dụng CC BY-SA 4.0. <a className="text-blue-700 underline" href="https://creativecommons.org/licenses/by-sa/4.0/">Điều khoản giấy phép</a> · <a className="text-blue-700 underline" href="https://github.com/thichhoc-org/thichhoc-dict/tree/4d6e92e8bcf8e3e762410c2b0a9f98fea8e62e5b/dict-en-vi/LICENSE-DATA">Giấy phép và ghi nhận của nguồn</a>.</p>
          </div>
        </details>
      </section>
    </div>
  );
}

function ProfileSettings({ save }: { save: () => void }) {
  const auth = useAuth();
  const { profile, updateProfile } = useLearningStore();
  const [name, setName] = useState(profile.name);
  const [username, setUsername] = useState(profile.username);
  const [email, setEmail] = useState(profile.email);
  const [avatar, setAvatar] = useState(profile.avatar);
  const [avatarError, setAvatarError] = useState('');
  useEffect(() => {
    setName(profile.name);
    setUsername(profile.username);
    setEmail(profile.email);
    setAvatar(profile.avatar);
  }, [profile.avatar, profile.email, profile.name, profile.username]);

  const chooseAvatar = (file?: File) => {
    setAvatarError('');
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setAvatarError('Chọn ảnh PNG, JPEG hoặc WebP.');
      return;
    }
    if (file.size > 400_000) {
      setAvatarError('Chọn ảnh nhỏ hơn 400 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setAvatar(reader.result);
    };
    reader.onerror = () => setAvatarError('Chưa đọc được ảnh đã chọn.');
    reader.readAsDataURL(file);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    updateProfile({ name: name.trim(), ...(username.trim() || profile.username ? {username: username.trim()} : {}), ...(auth.user ? {} : { email: email.trim() }), avatar });
    save();
  };

  return (
    <div className="space-y-5">
    <form onSubmit={submit} className="space-y-5">
      <FormHeading title="Hồ sơ cá nhân" description={auth.user ? 'Quản lý tên và ảnh đại diện của bạn.' : 'Đăng nhập để sử dụng hồ sơ trên các thiết bị của bạn.'} />
      <div className="flex items-center gap-4">
        {avatar
          ? <img src={avatar} alt="Ảnh đại diện" className="h-14 w-14 rounded-2xl object-cover" />
          : <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-lg font-bold text-blue-700">{name.slice(0, 2).toUpperCase()}</div>}
        <label className="votoi-secondary-button min-h-0 cursor-pointer py-2 text-xs"><UploadCloud size={14} /> Chọn ảnh<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(event) => chooseAvatar(event.target.files?.[0])} /></label>
      </div>
      {avatarError && <StatusMessage tone="error">{avatarError}</StatusMessage>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Họ và tên"><input required minLength={2} maxLength={60} value={name} onChange={(event) => setName(event.target.value)} className={inputClass} /></Field>
        <Field label="Tên người dùng"><input minLength={3} maxLength={32} pattern="[A-Za-z0-9_-]+" value={username} onChange={(event) => setUsername(event.target.value)} className={inputClass} /></Field>
        <Field label="Email"><input required type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} readOnly={Boolean(auth.user)} className={`${inputClass} ${auth.user ? 'opacity-60' : ''}`} /></Field>
        <Field label={auth.user ? 'Ngày đăng ký' : 'Ngày tạo hồ sơ'}><input readOnly value={profile.createdAt} className={`${inputClass} opacity-60`} /></Field>
      </div>
      {!auth.user && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-900">
        <p className="font-semibold text-amber-900">Hồ sơ trong trình duyệt</p>
        <p className="mt-1">Đăng nhập để đồng bộ hồ sơ và tiến độ học.</p>
      </div>}
      <SaveButton />
    </form>
    </div>
  );
}

function LocalImportPanel() {
  const store = useLearningStore();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  return <div className="votoi-card-soft p-4">
    <h3 className="text-sm font-semibold text-blue-800">Nhập tiến độ từ trình duyệt</h3>
    <p className="mt-1 text-xs leading-5 text-slate-600">Chuyển từ đã học và các buổi ôn trên thiết bị này vào tài khoản một lần.</p>
    {message && <p role="status" className="mt-2 text-xs text-slate-700">{message}</p>}
    <button type="button" disabled={busy} onClick={() => {
      if (!window.confirm('Nhập tiến độ trên trình duyệt này vào tài khoản? Bạn chỉ có thể nhập một lần.')) return;
      setBusy(true);
      setMessage('');
      void store.importLocalProgress()
        .then(() => setMessage('Đã nhập tiến độ.'))
        .catch((error: unknown) => setMessage(error instanceof ApiError ? error.message : 'Chưa nhập được tiến độ.'))
        .finally(() => setBusy(false));
    }} className="votoi-secondary-button mt-3 min-h-0 px-3 py-2 text-xs disabled:opacity-50">
      {busy ? 'Đang nhập…' : `Nhập ${store.localProgressCount} hoạt động đã lưu`}
    </button>
  </div>;
}

function AccountSecurity() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sessions, setSessions] = useState<{ id: string; userAgent: string | null; createdAt: string; expiresAt: string }[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [sessionsError, setSessionsError] = useState('');
  useEffect(() => {
    let active = true;
    void apiRequest<{ sessions: typeof sessions }>('/users/me/sessions')
      .then(({ sessions: activeSessions }) => { if (active) setSessions(activeSessions); })
      .catch((reason: unknown) => {
        if (active) setSessionsError(reason instanceof ApiError ? reason.message : 'Chưa tải được danh sách phiên.');
      });
    return () => { active = false; };
  }, []);
  return <div className="space-y-4 rounded-xl border border-border p-4">
    <h3 className="text-sm font-semibold text-slate-900">Bảo mật tài khoản</h3>
    <p className="text-xs leading-5 text-slate-500">Quản lý thiết bị đăng nhập và mật khẩu.</p>
    <div className="rounded-lg border border-border p-3">
      <h4 className="text-xs font-semibold text-slate-700">Phiên đang hoạt động</h4>
      {sessionsError && <p role="alert" className="mt-2 text-xs text-rose-700">{sessionsError}</p>}
      {!sessionsError && sessions.length === 0 && <p className="mt-2 text-xs text-slate-500">Không có phiên nào đang hoạt động.</p>}
      <ul className="mt-2 space-y-2">
        {sessions.map((session) => <li key={session.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="min-w-0 flex-1 truncate text-slate-500">{session.userAgent || 'Trình duyệt khác'} · {new Date(session.createdAt).toLocaleString('vi-VN')}</span>
          <button type="button" onClick={() => {
            void apiRequest<void>(`/users/me/sessions/${encodeURIComponent(session.id)}`, { method: 'DELETE' })
              .then(() => setSessions((current) => current.filter(({ id }) => id !== session.id)))
              .catch((reason: unknown) => setSessionsError(reason instanceof ApiError ? reason.message : 'Chưa kết thúc được phiên này.'));
          }} className="shrink-0 rounded-lg border border-rose-500/15 px-2.5 py-1.5 font-semibold text-rose-700 hover:bg-rose-500/[0.06]">Kết thúc phiên</button>
        </li>)}
      </ul>
    </div>
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => {
      event.preventDefault();
      setError('');
      setMessage('');
      setBusy(true);
      void apiRequest<void>('/users/me/password', { method: 'PATCH', body: JSON.stringify({ currentPassword, newPassword }) })
        .then(() => { auth.clearLocalSession(); navigate('/login', { replace:true, state:{resetComplete:true} }); })
        .catch((reason: unknown) => setError(reason instanceof ApiError ? reason.message : 'Chưa đổi được mật khẩu.'))
        .finally(() => setBusy(false));
    }}>
      <Field label="Mật khẩu hiện tại"><input type="password" autoComplete="current-password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className={inputClass} /></Field>
      <Field label="Mật khẩu mới"><input type="password" autoComplete="new-password" minLength={10} maxLength={128} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className={inputClass} /></Field>
      <button disabled={busy} className="votoi-primary-button w-fit min-h-9 rounded-lg px-3 py-2 text-xs">{busy ? 'Đang lưu…' : 'Đổi mật khẩu'}</button>
    </form>
    {message && <p role="status" className="text-xs text-emerald-700">{message}</p>}
    {error && !confirmDelete && <p role="alert" className="text-xs text-rose-700">{error}</p>}
    <Button variant="danger" onClick={() => {setError(''); setConfirmDelete(true);}}>Xóa tài khoản</Button>
    <Dialog open={confirmDelete} alert title="Xóa tài khoản?" description="Tài khoản, từ đã lưu và tiến độ học sẽ bị xóa vĩnh viễn." onClose={() => {if (!deleting) {setConfirmDelete(false);setDeletePassword('');}}}>
      <form className="space-y-4" onSubmit={async event => {
        event.preventDefault();
        if (deleting) return;
        setDeleting(true);
        setError('');
        try {
          await apiRequest('/users/me', {method:'DELETE', body:JSON.stringify({password:deletePassword, confirmation:'DELETE'})});
          auth.clearLocalSession();
          navigate('/register', {replace:true});
        } catch (reason) {setError(reason instanceof ApiError ? reason.message : 'Chưa thể xóa tài khoản.');}
        finally {setDeleting(false);}
      }}>
        <Field label="Nhập mật khẩu để xác nhận"><input className={inputClass} type="password" autoComplete="current-password" value={deletePassword} required onChange={e=>setDeletePassword(e.target.value)}/></Field>
        {error && <StatusMessage tone="error">{error}</StatusMessage>}
        <div className="flex flex-wrap justify-end gap-2"><Button variant="secondary" disabled={deleting} onClick={()=>{setConfirmDelete(false);setDeletePassword('');}}>Hủy</Button><Button variant="danger" loading={deleting} type="submit">Xóa vĩnh viễn</Button></div>
      </form>
    </Dialog>
  </div>;
}

function LearningSettings({save}: {save:()=>void}) {
  const {preferences, updatePreferences, selectTargetLanguage} = useLearningStore();
  const [words, setWords] = useState(String(preferences.dailyGoalWords));
  const [minutes, setMinutes] = useState(String(preferences.dailyGoalMinutes));
  const [level, setLevel] = useState(preferences.level);
  const [changing, setChanging] = useState(false);
  useEffect(() => {
    setWords(String(preferences.dailyGoalWords));
    setMinutes(String(preferences.dailyGoalMinutes));
    setLevel(preferences.level);
  }, [preferences.dailyGoalWords, preferences.dailyGoalMinutes, preferences.level]);

  return <div className="space-y-6">
    <FormHeading title="Ngôn ngữ đang học" description="Mỗi ngôn ngữ có lịch ôn và tiến độ riêng."/>
    <div className="settings-choices">{LEARNING_LANGUAGES.map(language =>
      <button key={language.code} type="button" disabled={changing} className="settings-choice" aria-pressed={preferences.targetLanguage === language.code}
        onClick={async () => {
          if (preferences.targetLanguage === language.code) return;
          setChanging(true);
          try {await selectTargetLanguage(language.code);} finally {setChanging(false);}
        }}>
        {language.code === 'en' ? 'Tiếng Anh' : 'Tiếng Trung'}{preferences.targetLanguage === language.code && <Check size={17}/>}
      </button>)}</div>
    <form className="space-y-5" onSubmit={(event) => {
      event.preventDefault();
      updatePreferences({dailyGoalWords:Number(words), dailyGoalMinutes:Number(minutes), ...(level !== preferences.level ? {level} : {})});
      save();
    }}>
      <FormHeading title="Mục tiêu mỗi ngày" description="Chọn số từ và thời gian phù hợp với lịch của bạn."/>
      <div className="settings-goals">
        <Field label="Số từ mỗi ngày"><input type="number" min="1" max="500" step="1" required value={words} onChange={e=>setWords(e.target.value)} className={inputClass}/></Field>
        <Field label="Số phút mỗi ngày"><input type="number" min="1" max="1440" step="1" required value={minutes} onChange={e=>setMinutes(e.target.value)} className={inputClass}/></Field>
        <Field label="Trình độ"><select className={inputClass} value={level} onChange={e=>setLevel(e.target.value as typeof level)}>
          <option value="Beginner">Sơ cấp</option><option value="Intermediate">Trung cấp</option><option value="Advanced">Nâng cao</option>
        </select></Field>
      </div><SaveButton/>
    </form>
  </div>;
}

function FormHeading({ title, description }: { title: string; description: string }) {
  return <div className="mb-5 border-b border-border pb-4"><h2 className="text-base font-bold text-slate-900">{title}</h2><p className="mt-1 text-xs leading-5 text-muted">{description}</p></div>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <FormField label={label}>{children}</FormField>;
}

function SaveButton({ onClick }: { onClick?: () => void }) {
  return <Button type="submit" onClick={onClick} className="text-xs">Lưu thay đổi</Button>;
}

const inputClass = 'votoi-input font-normal';
