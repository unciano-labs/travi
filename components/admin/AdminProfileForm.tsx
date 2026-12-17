'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, CheckCircle2, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { updateAdminProfile } from '@/actions/admin';
import CardBox from '@/components/ui/CardBox';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';

interface AdminProfileFormProps {
  email: string;
  initialFullName: string;
}

export function AdminProfileForm({ email, initialFullName }: AdminProfileFormProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState(initialFullName);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const clearFeedback = () => {
    setSuccessMsg('');
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setErrorMsg('Display name is required.');
      return;
    }

    const wantsPasswordChange = newPassword.length > 0 || confirmPassword.length > 0;
    if (wantsPasswordChange) {
      if (!currentPassword) {
        setErrorMsg('Enter your current password to set a new one.');
        return;
      }
      if (newPassword.length < 8) {
        setErrorMsg('New password must be at least 8 characters.');
        return;
      }
      if (newPassword !== confirmPassword) {
        setErrorMsg('New passwords do not match.');
        return;
      }
    }

    setIsSaving(true);
    const res = await updateAdminProfile({
      fullName: trimmedName,
      currentPassword: wantsPasswordChange ? currentPassword : '',
      newPassword: wantsPasswordChange ? newPassword : '',
      confirmPassword: wantsPasswordChange ? confirmPassword : '',
    });

    if (res.success) {
      if (res.passwordUpdated && res.nameUpdated) {
        setSuccessMsg('Profile name and password updated.');
      } else if (res.passwordUpdated) {
        setSuccessMsg('Password updated successfully. Other sessions have been signed out.');
      } else if (res.nameUpdated) {
        setSuccessMsg('Display name updated.');
      } else {
        setSuccessMsg('Profile details are already up to date.');
      }
      if (wantsPasswordChange) {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }
      router.refresh();
    } else {
      setErrorMsg(res.error || 'Failed to update admin profile.');
    }
    setIsSaving(false);
  };

  return (
    <CardBox className="h-full">
      <div>
        <h5 className="card-title">Admin Profile</h5>
        <p className="text-sm text-muted-foreground">Manage your display name and sign-in password.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="admin-email">Email Address</Label>
          <Input
            id="admin-email"
            type="email"
            value={email}
            disabled
            className="bg-muted/50"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="admin-full-name">Display Name</Label>
          <Input
            id="admin-full-name"
            type="text"
            value={fullName}
            maxLength={200}
            onChange={(e) => {
              setFullName(e.target.value);
              clearFeedback();
            }}
            placeholder="Admin User"
          />
        </div>

        <div className="border-t border-border pt-4 space-y-4">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Change Password (optional)
          </p>

          <div className="space-y-2">
            <Label htmlFor="admin-current-password">Current Password</Label>
            <div className="relative">
              <Input
                id="admin-current-password"
                type={showCurrent ? 'text' : 'password'}
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  clearFeedback();
                }}
                placeholder="Enter current password"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="admin-new-password">New Password</Label>
            <div className="relative">
              <Input
                id="admin-new-password"
                type={showNew ? 'text' : 'password'}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  clearFeedback();
                }}
                placeholder="At least 8 characters"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                aria-label={showNew ? 'Hide new password' : 'Show new password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="admin-confirm-password">Confirm New Password</Label>
            <Input
              id="admin-confirm-password"
              type={showNew ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                clearFeedback();
              }}
              placeholder="Re-enter new password"
            />
          </div>
        </div>

        {errorMsg && (
          <Alert variant="lighterror">
            <AlertCircle />
            <AlertDescription>{errorMsg}</AlertDescription>
          </Alert>
        )}
        {successMsg && (
          <Alert variant="lightsuccess">
            <CheckCircle2 />
            <AlertDescription>{successMsg}</AlertDescription>
          </Alert>
        )}

        <div className="flex justify-end pt-1">
          <Button type="submit" disabled={isSaving}>
            {isSaving && <Loader2 className="animate-spin" />}
            Save Changes
          </Button>
        </div>
      </form>
    </CardBox>
  );
}

