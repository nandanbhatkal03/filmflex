
import React from "react";

const Terms: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto py-8">
      <h1 className="text-3xl font-bold text-white mb-6">Terms of Service</h1>
      
      <div className="bg-filmflex-dark/60 rounded-lg p-6 border border-white/10 prose prose-invert max-w-none">
        <p className="text-gray-300">Last Updated: May 7, 2025</p>
        
        <div className="mt-6 space-y-6">
          <section>
            <h2 className="text-2xl font-semibold text-white">1. Introduction</h2>
            <p className="text-gray-300">Welcome to FilmFlex, an online movie ticket booking platform. These Terms of Service ("Terms") govern your access to and use of the FilmFlex website, mobile application, and services. By accessing or using our services, you agree to be bound by these Terms and our Privacy Policy.</p>
          </section>
          
          <section>
            <h2 className="text-2xl font-semibold text-white">2. Definitions</h2>
            <p className="text-gray-300">"FilmFlex," "we," "us," and "our" refer to FilmFlex, Inc. and its subsidiaries and affiliates.</p>
            <p className="text-gray-300">"Services" refers to the FilmFlex website, mobile application, and any other services offered by FilmFlex.</p>
            <p className="text-gray-300">"User," "you," and "your" refer to the person accessing or using the Services.</p>
            <p className="text-gray-300">"Content" refers to text, images, photos, audio, video, and all other forms of data or communication.</p>
          </section>
          
          <section>
            <h2 className="text-2xl font-semibold text-white">3. Account Registration</h2>
            <p className="text-gray-300">To use certain features of our Services, you may need to register for an account. You agree to provide accurate, current, and complete information during the registration process and to update such information to keep it accurate, current, and complete.</p>
            <p className="text-gray-300">You are responsible for safeguarding your account and for all activities that occur under your account. You agree to notify FilmFlex immediately of any unauthorized use of your account.</p>
          </section>
          
          <section>
            <h2 className="text-2xl font-semibold text-white">4. Booking and Payment</h2>
            <p className="text-gray-300">FilmFlex provides a platform for users to book movie tickets from participating theaters. When you make a booking, you agree to pay all fees and taxes associated with your transaction.</p>
            <p className="text-gray-300">Once a booking is confirmed, it is subject to the cancellation and refund policies of the respective theater. FilmFlex is not responsible for theater-specific policies regarding cancellations, refunds, or exchanges.</p>
            <p className="text-gray-300">All payment information provided must be accurate and complete. You authorize FilmFlex to charge the designated payment method for all fees and taxes applicable to your transaction.</p>
          </section>
          
          <section>
            <h2 className="text-2xl font-semibold text-white">5. User Conduct</h2>
            <p className="text-gray-300">You agree not to use the Services to:</p>
            <ul className="list-disc pl-6 text-gray-300 space-y-2">
              <li>Violate any applicable laws or regulations</li>
              <li>Impersonate any person or entity</li>
              <li>Engage in any activity that interferes with or disrupts the Services</li>
              <li>Attempt to gain unauthorized access to any part of the Services</li>
              <li>Use the Services for any fraudulent or illegal purpose</li>
              <li>Harass, abuse, or harm another person</li>
            </ul>
          </section>
          
          <section>
            <h2 className="text-2xl font-semibold text-white">6. Intellectual Property</h2>
            <p className="text-gray-300">The Services and its original content, features, and functionality are owned by FilmFlex and are protected by international copyright, trademark, patent, trade secret, and other intellectual property laws.</p>
            <p className="text-gray-300">You may not reproduce, distribute, modify, create derivative works of, publicly display, publicly perform, republish, download, store, or transmit any of the material on our Services without the prior written consent of FilmFlex.</p>
          </section>
          
          <section>
            <h2 className="text-2xl font-semibold text-white">7. Limitation of Liability</h2>
            <p className="text-gray-300">In no event shall FilmFlex, its directors, employees, partners, agents, suppliers, or affiliates be liable for any indirect, incidental, special, consequential, or punitive damages, including without limitation, loss of profits, data, use, goodwill, or other intangible losses, resulting from your access to or use of or inability to access or use the Services.</p>
          </section>
          
          <section>
            <h2 className="text-2xl font-semibold text-white">8. Changes to Terms</h2>
            <p className="text-gray-300">We reserve the right to modify these Terms at any time. We will provide notice of any significant changes by posting the new Terms on this page and updating the "Last Updated" date.</p>
            <p className="text-gray-300">Your continued use of the Services after any such changes constitutes your acceptance of the new Terms.</p>
          </section>
          
          <section>
            <h2 className="text-2xl font-semibold text-white">9. Contact Us</h2>
            <p className="text-gray-300">If you have any questions about these Terms, please contact us at legal@filmflex.com.</p>
          </section>
        </div>
      </div>
    </div>
  );
};

export default Terms;
