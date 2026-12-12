'use client';
import { useEffect, useState } from 'react';
import { api, type Me } from './api';

export function useMe() {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    api<Me>('/api/auth/me').then(setMe).catch(() => setMe(null));
  }, []);
  return me;
}
