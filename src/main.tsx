import { createRoot } from 'react-dom/client';
import App from './App';
import { lang, t } from './i18n';
import './styles.css';

document.documentElement.lang = lang;
document.title = t.appName;

createRoot(document.getElementById('root')!).render(<App />);
