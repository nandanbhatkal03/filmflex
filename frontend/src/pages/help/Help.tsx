
import React from "react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";

const Help: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto py-8">
      <h1 className="text-3xl font-bold text-white mb-6">Help Center</h1>
      
      <div className="bg-filmflex-dark/60 rounded-lg p-6 mb-8 border border-white/10">
        <h2 className="text-2xl font-semibold text-white mb-4">How can we help you?</h2>
        <div className="relative">
          <input
            type="text"
            placeholder="Search for help topics..."
            className="w-full h-12 pl-5 pr-12 rounded-lg bg-filmflex-secondary border border-white/20 text-white focus:outline-none focus:ring-1 focus:ring-filmflex-primary"
          />
          <Button className="absolute right-2 top-1 bg-filmflex-primary hover:bg-filmflex-primary/90">
            Search
          </Button>
        </div>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        <div className="bg-filmflex-dark/60 rounded-lg p-6 border border-white/10 hover:border-filmflex-primary/50 transition-all">
          <h3 className="text-xl font-semibold text-white mb-3">Booking Issues</h3>
          <p className="text-gray-300 mb-4">Having trouble with your ticket booking or payment? Find solutions here.</p>
          <Button variant="link" className="text-filmflex-primary-text p-0" asChild>
            <Link to="/faq#booking">Learn More</Link>
          </Button>
        </div>
        
        <div className="bg-filmflex-dark/60 rounded-lg p-6 border border-white/10 hover:border-filmflex-primary/50 transition-all">
          <h3 className="text-xl font-semibold text-white mb-3">Account Help</h3>
          <p className="text-gray-300 mb-4">Need assistance with your account, login information or profile settings?</p>
          <Button variant="link" className="text-filmflex-primary-text p-0" asChild>
            <Link to="/faq#account">Learn More</Link>
          </Button>
        </div>
        
        <div className="bg-filmflex-dark/60 rounded-lg p-6 border border-white/10 hover:border-filmflex-primary/50 transition-all">
          <h3 className="text-xl font-semibold text-white mb-3">Theater Information</h3>
          <p className="text-gray-300 mb-4">Questions about our theaters, amenities, accessibility or location details?</p>
          <Button variant="link" className="text-filmflex-primary-text p-0" asChild>
            <Link to="/theaters">Learn More</Link>
          </Button>
        </div>
        
        <div className="bg-filmflex-dark/60 rounded-lg p-6 border border-white/10 hover:border-filmflex-primary/50 transition-all">
          <h3 className="text-xl font-semibold text-white mb-3">Contact Support</h3>
          <p className="text-gray-300 mb-4">Can't find what you're looking for? Contact our customer support team directly.</p>
          <Button variant="link" className="text-filmflex-primary-text p-0" asChild>
            <Link to="/contact">Contact Us</Link>
          </Button>
        </div>
      </div>
      
      <div className="bg-filmflex-dark/60 rounded-lg p-6 border border-white/10">
        <h2 className="text-2xl font-semibold text-white mb-4">Popular Help Topics</h2>
        <ul className="space-y-3">
          <li className="border-b border-white/10 pb-3">
            <Link to="/faq#refunds" className="text-gray-300 hover:text-filmflex-primary-text">How do I get a refund for my tickets?</Link>
          </li>
          <li className="border-b border-white/10 pb-3">
            <Link to="/faq#cancellation" className="text-gray-300 hover:text-filmflex-primary-text">Can I cancel or modify my booking?</Link>
          </li>
          <li className="border-b border-white/10 pb-3">
            <Link to="/faq#payments" className="text-gray-300 hover:text-filmflex-primary-text">Which payment methods are accepted?</Link>
          </li>
          <li className="border-b border-white/10 pb-3">
            <Link to="/faq#membership" className="text-gray-300 hover:text-filmflex-primary-text">How does the membership program work?</Link>
          </li>
          <li>
            <Link to="/faq#tickets" className="text-gray-300 hover:text-filmflex-primary-text">How do I retrieve my e-tickets?</Link>
          </li>
        </ul>
      </div>
    </div>
  );
};

export default Help;
