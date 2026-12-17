import type {Metadata} from 'next';import './globals.css';import PWARegister from '@/components/PWARegister';
export const metadata:Metadata={title:'AJ SMART PARLOUR | Digital Loyalty Club',description:'A little style. A lot of rewards.',manifest:'/manifest.json',themeColor:'#7655C9'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body><PWARegister/>{children}</body></html>}
