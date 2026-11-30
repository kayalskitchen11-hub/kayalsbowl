import './globals.css';

export const metadata = {
  title: 'Kayal’s Kitchen | Fruit Bowls & Detox Water',
  description: 'Build your own fruit bowl, pair it with infused water, and make it a weekly ritual.',
};

export const viewport = { themeColor: '#fbf8ed' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body id="top">{children}</body>
    </html>
  );
}
