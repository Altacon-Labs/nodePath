import {AuthScreen} from '@/components/AuthScreen';

export const metadata = {
  title: 'Sign in — NodePath'
};

export default function SignInPage() {
  return <AuthScreen mode="login" />;
}
