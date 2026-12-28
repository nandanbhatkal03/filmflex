
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { CalendarIcon, Clock, Percent, ThumbsUp, Ticket, Store } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { homeAPI, apiErrorMessage } from "@/utils/api";

interface Promo {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  code: string;
  type: "discount" | "bogo" | "combo" | "upgrade";
  discount: number;
  validUntil: string | null;
  note: string;
  redeemOnline: boolean;
}

const Offers: React.FC = () => {
  const { toast } = useToast();
  const [offers, setOffers] = useState<Promo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [appliedCode, setAppliedCode] = useState<string>(() => {
    try {
      return JSON.parse(localStorage.getItem("appliedOffer") || "null")?.code || "";
    } catch {
      return "";
    }
  });

  useEffect(() => {
    homeAPI
      .getPromos()
      .then((data: Promo[]) => setOffers(data))
      .catch((err: unknown) => setError(apiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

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
        return <Percent className="h-8 w-8 text-filmflex-primary-text" />;
    }
  };

  const formatValidUntil = (value: string | null) =>
    value
      ? new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })
      : "Ongoing";

  const handleApplyOffer = (offer: Promo) => {
    // Only the code is stored; the server checks the offer's rules and computes the discount at checkout.
    localStorage.setItem("appliedOffer", JSON.stringify({ code: offer.code }));
    setAppliedCode(offer.code);
    toast({
      title: "Offer saved",
      description: `${offer.code} will be applied at checkout if your booking qualifies.`,
    });
  };

  return (
    <div className="max-w-6xl mx-auto py-8">
      <h1 className="text-3xl font-bold text-white mb-2">Special Offers</h1>
      <p className="text-gray-400 mb-8">Discover our latest deals and promotions to enhance your movie experience.</p>

      {loading && <p className="text-gray-400">Loading offers...</p>}
      {error && <p className="text-red-400">Could not load offers: {error}</p>}
      {!loading && !error && offers.length === 0 && (
        <p className="text-gray-400">There are no offers running right now. Check back soon.</p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {offers.map((offer) => (
          <div key={offer.id} className="bg-filmflex-dark/60 rounded-lg overflow-hidden border border-white/10 hover:border-filmflex-primary/60 transition-all duration-300">
            <div className="relative h-48 bg-filmflex-secondary">
              {offer.imageUrl && (
                <img
                  src={offer.imageUrl}
                  alt={offer.title}
                  className="w-full h-full object-cover"
                />
              )}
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
                  {offer.note && <p className="text-xs text-gray-400 mb-2">{offer.note}</p>}
                  <div className="flex items-center gap-2 text-sm text-gray-400">
                    <CalendarIcon className="h-4 w-4" />
                    <span>Valid until: {formatValidUntil(offer.validUntil)}</span>
                  </div>
                </div>
              </div>

              <div className="bg-filmflex-dark/80 rounded py-2 px-3 flex justify-between items-center">
                <div>
                  <span className="text-xs text-gray-400">Promo Code</span>
                  <p className="font-mono font-medium text-filmflex-primary-text">{offer.code}</p>
                </div>
                {offer.redeemOnline ? (
                  <Button
                    size="sm"
                    className="bg-filmflex-primary hover:bg-filmflex-primary/90"
                    disabled={appliedCode === offer.code}
                    onClick={() => handleApplyOffer(offer)}
                  >
                    {appliedCode === offer.code ? "Saved" : "Apply"}
                  </Button>
                ) : (
                  <span className="flex items-center gap-1 text-xs text-gray-300">
                    <Store className="h-4 w-4" /> Redeem at theater
                  </span>
                )}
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
                <Button asChild size="lg" className="bg-filmflex-primary hover:bg-filmflex-primary/90">
                  <Link to="/register">Join Now</Link>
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
