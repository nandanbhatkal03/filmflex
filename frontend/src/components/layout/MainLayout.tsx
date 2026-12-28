
import React from "react";
import { Outlet } from "react-router-dom";
import { Suspense } from "react";
import PageLoader from "@/components/PageLoader";
import Navbar from "./Navbar";
import Footer from "./Footer";

const MainLayout: React.FC = () => {
  return (
    <div className="flex flex-col min-h-screen bg-filmflex-secondary">
      <Navbar />
      <main className="flex-grow container mx-auto px-4 py-6">
        {/* The page chunk loads inside the layout, so the navigation stays put. */}
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
};

export default MainLayout;
