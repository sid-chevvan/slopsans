import './style.css';

export const metadata = {
  title: 'Slop Sans',
  description:
    'Paste text to see which English clichés Slop Sans underlines. Everything stays on your device.',
};

export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
