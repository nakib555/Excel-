import React from 'react';
import { AppRoot } from './app/index';
import { ThemeProvider } from './app/theme/ThemeProvider';
import { WorkspaceFeedbackProvider } from './components/ui/WorkspaceFeedback';

const App: React.FC = () => {
  return (
    <ThemeProvider>
      <WorkspaceFeedbackProvider>
        <AppRoot />
      </WorkspaceFeedbackProvider>
    </ThemeProvider>
  );
};

export default App;
