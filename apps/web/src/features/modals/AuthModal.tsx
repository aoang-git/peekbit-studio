import { useEffect, useState, type FormEvent } from 'react';
import { LogIn, UserPlus, X } from 'lucide-react';
import { httpCloudProvider } from '@/services/cloud/httpProvider';
import type { CloudUser } from '@/services/cloud/types';

export function AuthModal({
  open,
  onClose,
  onAuthenticated,
}: {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: CloudUser) => void;
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrMsg(null);
    setPassword('');
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    setBusy(true);
    try {
      const user =
        mode === 'login'
          ? await httpCloudProvider.login(username.trim(), password)
          : await httpCloudProvider.register(username.trim(), password);
      onAuthenticated(user);
      onClose();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : '操作失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="modal-wrap"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal sm" style={{ maxWidth: 420 }}>
        <div className="m-head">
          <div>
            <div className="eyebrow">PeekBit Account</div>
            <h3>{mode === 'login' ? '登录账号' : '注册新账号'}</h3>
          </div>
          <button className="btn icon" style={{ marginLeft: 'auto' }} onClick={onClose}>
            <X className="ic" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)}>
          <div className="m-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="seg full">
              <button
                type="button"
                className={mode === 'login' ? 'active' : ''}
                onClick={() => {
                  setMode('login');
                  setErrMsg(null);
                }}
              >
                登录
              </button>
              <button
                type="button"
                className={mode === 'register' ? 'active' : ''}
                onClick={() => {
                  setMode('register');
                  setErrMsg(null);
                }}
              >
                注册
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-2)' }}>
                用户名（登录名与社区署名二合一）
              </label>
              <input
                type="text"
                placeholder="3–24 位中英文、数字或下划线"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                minLength={3}
                maxLength={24}
                autoFocus
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-2)' }}>
                密码
              </label>
              <input
                type="password"
                placeholder="至少 6 位"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                maxLength={128}
              />
            </div>

            {mode === 'register' && (
              <div className="muted" style={{ fontSize: 11.5, lineHeight: 1.5 }}>
                用户名仅用于社区发布署名，请牢记设定密码（暂不设邮箱验证与自助找回）。
              </div>
            )}

            {errMsg && (
              <div style={{ fontSize: 12, color: 'var(--danger)' }}>{errMsg}</div>
            )}
          </div>

          <div className="m-foot">
            <span className="spacer" />
            <button type="button" className="btn" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="btn primary" disabled={busy}>
              {mode === 'login' ? <LogIn className="ic" /> : <UserPlus className="ic" />}
              {busy ? '处理中…' : mode === 'login' ? '立即登录' : '注册并登录'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
