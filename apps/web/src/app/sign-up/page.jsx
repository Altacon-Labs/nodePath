import {AuthScreen} from '@/components/AuthScreen';

export const metadata = {
  title: 'Create your account — NodePath'
};

export default function SignUpPage() {
  return <AuthScreen mode="sign-up" />;
}
