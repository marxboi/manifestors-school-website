import TopBar from "@/components/layout/TopBar";
import Header from "@/components/layout/Header";
import Hero from "@/components/sections/Hero";
import About from "@/components/sections/About";
import Programmes from "@/components/sections/Programmes";
import MissionVision from "@/components/sections/MissionVision";
import Features from "@/components/sections/Features";
import Contact from "@/components/sections/Contact";
import Footer from "@/components/layout/Footer";

export default function HomePage() {
  return (
    <main>
      <TopBar />
      <Header />
      <Hero />
      <About />
      <Programmes />
      <MissionVision />
      <Features />
      <Contact />
      <Footer />
    </main>
  );
}
