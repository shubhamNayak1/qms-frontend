import React from 'react';
import { Alert, Button } from '@mui/material';

/** Keeps the menu usable when one page fails; `resetKey` (the address) clears the message on the next page. */
class ErrorBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidUpdate(prev) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => window.location.reload()}>Reload</Button>}>
        This page stopped working. Reload it; if it happens again, tell your administrator what you were doing.
      </Alert>
    );
  }
}

export default ErrorBoundary;
