import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './auth/AuthContext';
import { LearningStoreProvider } from './data/LearningStore';
import './index.css';
import './studio.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <LearningStoreProvider>
          <App />
        </LearningStoreProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
