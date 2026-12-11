import React from 'react';
import { AppRoot } from './app/index';
import { WorkspaceFeedbackProvider } from './components/ui/WorkspaceFeedback';

const App: React.FC = () => {
  return (
    <WorkspaceFeedbackProvider>
      <AppRoot />
    </WorkspaceFeedbackProvider>
  );
};

export default App;
