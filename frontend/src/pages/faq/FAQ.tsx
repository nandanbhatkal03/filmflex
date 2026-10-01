import React, { useState } from "react";
import { 
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";

const FAQ: React.FC = () => {
  const [activeCategory, setActiveCategory] = useState("general");
  
  // FAQ categories and questions
  const faqData = {
    general: [
      { 
        question: "What is FilmFlex?", 
        answer: "FilmFlex is an online movie ticket booking platform that allows you to browse movies, select showtimes, choose seats, and purchase tickets for cinemas across the country, all from the comfort of your device." 
      },
      {
        question: "How do I create an account?",
        answer: "To create an account, click on the 'Register' button on the top right of the page. Fill in your details including name, email address, and password. You'll receive a verification email to confirm your account."
      },
      {
        question: "Are there any fees for using FilmFlex?",
        answer: "FilmFlex doesn't charge any platform fees for using our service. However, theaters may have their own convenience fees which will be clearly displayed during the checkout process."
      }
    ],
    booking: [
      {
        question: "How do I book movie tickets?",
        answer: "To book tickets, browse or search for a movie, select your preferred showtime and theater, choose your seats, select ticket types, proceed to payment, and complete your purchase. You'll receive confirmation via email."
      },
      {
        question: "Can I cancel or modify my booking?",
        answer: "Cancellation and modification policies depend on the individual theater. Generally, you can cancel tickets up to 2 hours before showtime for a full refund. Modifications can be made by contacting customer support."
      },
      {
        question: "How do I get a refund for my tickets?",
        answer: "If you're eligible for a refund based on the cancellation policy, the amount will be credited back to your original payment method within 5-7 business days."
      }
    ],
    account: [
      {
        question: "I forgot my password. How do I reset it?",
        answer: "Click on the 'Login' button, then select 'Forgot Password'. Enter your registered email address and you'll receive a password reset link valid for 24 hours."
      },
      {
        question: "How do I update my profile information?",
        answer: "After logging in, navigate to your profile by clicking on your account icon in the top right corner. Select 'Profile' and you can edit your personal information, payment methods, and preferences."
      },
      {
        question: "Can I link my FilmFlex account to my theater loyalty program?",
        answer: "Yes, you can link your theater loyalty accounts to your FilmFlex profile to earn points for bookings made through our platform. Go to your profile settings and select 'Linked Accounts' to set this up."
      }
    ],
    payments: [
      {
        question: "Which payment methods are accepted?",
        answer: "We accept all major credit and debit cards, PayPal, Apple Pay, Google Pay, and gift cards from participating theater chains."
      },
      {
        question: "Is my payment information secure?",
        answer: "Yes, we use industry-standard encryption and security protocols to protect your payment information. We are PCI DSS compliant and do not store your complete card details on our servers."
      },
      {
        question: "Can I save my payment methods for future bookings?",
        answer: "Yes, you can save your payment methods securely in your account for faster checkout in the future. You can manage saved payment methods in your account settings."
      }
    ],
    tickets: [
      {
        question: "How do I retrieve my e-tickets?",
        answer: "Your e-tickets will be sent to your registered email address after booking. You can also access them in the 'My Bookings' section of your account. Simply show the QR code on your phone at the theater."
      },
      {
        question: "Can I transfer my tickets to someone else?",
        answer: "Yes, you can transfer tickets by sharing the e-ticket link or QR code with another person. Some premium tickets may have restrictions on transfers."
      },
      {
        question: "What if I don't receive my e-tickets?",
        answer: "First, check your spam folder. If you still can't find your tickets, log in to your account and check the 'My Bookings' section. If the booking is confirmed but no tickets appear, contact customer support."
      }
    ]
  };

  return (
    <div className="max-w-4xl mx-auto py-8">
      <h1 className="text-3xl font-bold text-white mb-2">Frequently Asked Questions</h1>
      <p className="text-gray-400 mb-6">Find answers to the most common questions about using FilmFlex.</p>
      
      <Tabs defaultValue="general" onValueChange={setActiveCategory}>
        <TabsList className="grid grid-cols-2 md:grid-cols-5 mb-8">
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="booking" id="booking">Booking</TabsTrigger>
          <TabsTrigger value="account" id="account">Account</TabsTrigger>
          <TabsTrigger value="payments" id="payments">Payments</TabsTrigger>
          <TabsTrigger value="tickets" id="tickets">Tickets</TabsTrigger>
        </TabsList>
        
        {Object.keys(faqData).map((category) => (
          <TabsContent key={category} value={category}>
            <Accordion type="single" collapsible className="bg-filmflex-dark/60 rounded-lg border border-white/10 px-6">
              {faqData[category as keyof typeof faqData].map((faq, index) => (
                <AccordionItem key={index} value={`item-${index}`} className="border-b border-white/10 last:border-none">
                  <AccordionTrigger className="text-white hover:text-filmflex-primary">{faq.question}</AccordionTrigger>
                  <AccordionContent className="text-gray-300">
                    {faq.answer}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </TabsContent>
        ))}
      </Tabs>
      
      <div className="mt-10 text-center">
        <p className="text-gray-400 mb-4">Can't find what you're looking for?</p>
        <Button className="bg-filmflex-primary hover:bg-filmflex-primary/90" asChild>
          <Link to="/contact">Contact Support</Link>
        </Button>
      </div>
    </div>
  );
};

export default FAQ;
