'use client';

import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class FirebaseErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(readable);
      if (parsed && parsed.error) {
        readable = `Sync error (${parsed.operationType || 'read'} on ${
          parsed.path || 'workspace'
        }): ${parsed.error}`;
      }
    } catch {
      // keep original message
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#F6F5F0] dark:bg-[#0D1510]">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-3 text-[#DC2626] dark:text-rose-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-lg font-semibold">Workspace Sync Interrupted</h2>
            </div>
            <p className="text-sm text-[#4A5A50] dark:text-[#A3B5AA] leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1F3D2B] text-white text-sm font-medium hover:bg-[#162E20] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Reload TripSplit
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
