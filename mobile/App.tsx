import React from 'react';
import TalkieNestApp from './src/App';
import ErrorBoundary from './src/components/ErrorBoundary';

export default function App() {
  return (
    <ErrorBoundary>
      <TalkieNestApp />
    </ErrorBoundary>
  );
}
