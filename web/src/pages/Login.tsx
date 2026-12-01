import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Flame } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useVesta } from '@/store/VestaContext';

export const Login: React.FC = () => {
  const { login } = useVesta();
  const navigate = useNavigate();
  const [username, setUsername] = useState('owner');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setSubmitting(true);
    setError(null);
    try {
      await login(password, username.trim() || undefined);
      navigate('/app/inbox', { replace: true });
    } catch (err: any) {
      setError(err?.message || '口令验证失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm rounded-xl border bg-card p-6 shadow-sm">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="h-11 w-11 rounded-full bg-orange-500/10 text-orange-600 flex items-center justify-center mb-3">
            <Flame className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Vesta</h1>
          <p className="text-xs text-muted-foreground mt-1">
            守护圣火与内敛秩序 · 个人独立工作台
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="vesta-username">主账号</Label>
            <Input
              id="vesta-username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              placeholder="owner"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="vesta-password">访问口令</Label>
            <Input
              id="vesta-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              placeholder="请输入 Vesta 口令"
              autoFocus
            />
          </div>

          {error && (
            <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2">
              {error}
            </div>
          )}

          <Button type="submit" className="w-full" disabled={submitting || !password}>
            {submitting ? '正在验证...' : '进入工作台'}
          </Button>
        </form>
      </div>
    </div>
  );
};
