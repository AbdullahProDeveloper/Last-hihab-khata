// =====================================================================
// Smart Shop Management Pro — অ্যাপ্লিকেশন স্টার্টআপ ফাইল (Entry Point)
// এখান থেকে মূল App কম্পোনেন্ট এবং গ্লোবাল CSS লোড হয়।
// =====================================================================
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);
