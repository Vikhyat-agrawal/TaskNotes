import { Link } from 'react-router-dom';

const apkUrl = import.meta.env.VITE_ANDROID_APK_URL?.trim();

export default function Download() {
  return <main className="auth-shell">
    <section className="auth-card">
      <div className="brand">TaskNote</div>
      <h1>TaskNote for Android</h1>
      <p>Use your TaskNote account to access your categories, tasks, and notes on your phone.</p>
      {apkUrl?.startsWith('https://') ? <>
        <div className="auth-links"><a href={apkUrl}>Download Android APK</a></div>
        <p>Open the APK on your Android phone to install it. Android may ask you to allow installs from your browser.</p>
      </> : <p className="notice">The Android download is coming soon.</p>}
      <div className="auth-links"><Link to="/">Open TaskNote on the web</Link></div>
    </section>
  </main>;
}
