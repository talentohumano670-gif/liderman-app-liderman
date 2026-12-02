import { useMobile } from './store';

/** TODO (M1): shell — login, header, sync banner, screens, bottom nav. */
export default function MobileApp() {
  const { session } = useMobile();
  return <div style={{ padding: 24 }}>{session ? session.user.nombres : 'Login'}</div>;
}
