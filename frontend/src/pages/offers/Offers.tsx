
import React from "react";
import { Button } from "@/components/ui/button";
import { CalendarIcon, Clock, Percent, ThumbsUp, Ticket } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const Offers: React.FC = () => {
  const { toast } = useToast();

  const offers = [
    {
      id: 1,
      title: "Tuesday Special",
      description: "Get 20% off all movie tickets every Tuesday.",
      code: "FLEX20",
      validUntil: "December 31, 2025",
      image: "https://images.unsplash.com/photo-1485846234645-a62644f84728",
      type: "discount",
      discount: 20
    },
    {
      id: 2,
      title: "Weekend Family Pack",
      description: "Buy 4 tickets and get a free large popcorn on weekends.",
      code: "FAMILY4",
      validUntil: "August 15, 2025",
      image: "https://images.unsplash.com/photo-1521967906867-14ec9d64bee8",
      type: "combo",
      discount: 0
    },
    {
      id: 3,
      title: "Student Discount",
      description: "10% off with valid student ID. Available any day.",
      code: "STUDENT10",
      validUntil: "Ongoing",
      image: "https://images.unsplash.com/photo-1606639405070-a3113b9043b9",
      type: "discount",
      discount: 10
    },
    {
      id: 4,
      title: "Morning Show Deal",
      description: "30% off tickets for all shows before 12 PM.",
      code: "MORNING30",
      validUntil: "July 30, 2025",
      image: "https://images.unsplash.com/photo-1578849278619-e73a158e76c9",
      type: "discount",
      discount: 30
    },
    {
      id: 5,
      title: "Premium Experience",
      description: "Upgrade to premium seating for just ₹50 more.",
      code: "PREMIUM5",
      validUntil: "September 1, 2025",
      image: "https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c",
      type: "upgrade",
      discount: 0
    },
    {
      id: 6,
      title: "Member Mondays",
      description: "Members get buy-one-get-one-free tickets every Monday.",
      code: "MEMBOGO",
      validUntil: "Ongoing",
      image: "https://images.unsplash.com/photo-1536440136628-849c177e76a1",
      type: "bogo",
      discount: 50
    }
  ];

  const getOfferIcon = (type: string) => {
    switch (type) {
      case "discount":
        return <Percent className="h-8 w-8 text-green-400" />;
      case "combo":
        return <ThumbsUp className="h-8 w-8 text-blue-400" />;
      case "upgrade":
        return <Ticket className="h-8 w-8 text-purple-400" />;
      case "bogo":
        return <Clock className="h-8 w-8 text-yellow-400" />;
      default:
        return <Percent className="h-8 w-8 text-filmflex-primary" />;
    }
  };

  const handleApplyOffer = (offer: any) => {
    // Store offer in localStorage for checkout page
    localStorage.setItem('appliedOffer', JSON.stringify(offer));
    
    toast({
      title: "Offer Applied!",
      description: `${offer.code} has been applied. Use it during checkout.`,
    });
  };

  return (
    <div className="max-w-6xl mx-auto py-8">
      <h1 className="text-3xl font-bold text-white mb-2">Special Offers</h1>
      <p className="text-gray-400 mb-8">Discover our latest deals and promotions to enhance your movie experience.</p>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {offers.map((offer) => (
          <div key={offer.id} className="bg-filmflex-dark/60 rounded-lg overflow-hidden border border-white/10 hover:border-filmflex-primary/60 transition-all duration-300">
            <div className="relative h-48">
              <img 
                src={offer.image} 
                alt={offer.title} 
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-transparent"></div>
              <div className="absolute bottom-4 left-4 right-4">
                <h2 className="text-xl font-bold text-white">{offer.title}</h2>
              </div>
            </div>
            
            <div className="p-6 space-y-4">
              <div className="flex items-start gap-4">
                <div className="bg-filmflex-dark/80 p-3 rounded-lg">
                  {getOfferIcon(offer.type)}
                </div>
                <div>
                  <p className="text-gray-300 mb-2">{offer.description}</p>
                  <div className="flex items-center gap-2 text-sm text-gray-400">
                    <CalendarIcon className="h-4 w-4" />
                    <span>Valid until: {offer.validUntil}</span>
                  </div>
                </div>
              </div>
              
              <div className="bg-filmflex-dark/80 rounded py-2 px-3 flex justify-between items-center">
                <div>
                  <span className="text-xs text-gray-400">Promo Code</span>
                  <p className="font-mono font-medium text-filmflex-primary">{offer.code}</p>
                </div>
                <Button 
                  size="sm" 
                  className="bg-filmflex-primary hover:bg-filmflex-primary/90"
                  onClick={() => handleApplyOffer(offer)}
                >
                  Apply
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
      
      <div className="mt-12">
        <div className="bg-filmflex-dark/60 rounded-lg overflow-hidden border border-white/10">
          <div className="relative h-64">
            <img 
              src="https://images.unsplash.com/photo-1542204165-65bf26472b9b" 
              alt="Membership Benefits" 
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-black via-black/80 to-transparent"></div>
            <div className="absolute inset-0 flex flex-col justify-center p-8 md:max-w-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-white mb-4">Join Our Membership Program</h2>
              <p className="text-gray-300 mb-6">
                Become a FilmFlex member today and enjoy exclusive benefits, including discounted tickets, free upgrades, and early access to premieres.
              </p>
              <div>
                <Button size="lg" className="bg-filmflex-primary hover:bg-filmflex-primary/90">
                  Join Now
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Offers;
