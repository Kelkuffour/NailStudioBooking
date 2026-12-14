// Rose's admin at /admin/: sign-in, password reset, Requests, Upcoming, Time off and Insights.
// Its own page and bundle, so clients never download it. The tab is kept in the address (#upcoming, #insights).
import './owner/reset'; // first: reads a password-reset link before the database client clears it
import { createRoot } from 'react-dom/client';
import MyBookings from './owner/MyBookings';

createRoot(document.getElementById('root')!).render(<MyBookings />);
