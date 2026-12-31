import { Component } from 'react';

export default class AppErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="auth-shell">
      <section className="auth-card" role="alert">
        <h1>TaskNote couldn’t open</h1>
        <button className="button primary" type="button" onClick={() => window.location.reload()}>Reload TaskNote</button>
      </section>
    </main>;
  }
}
