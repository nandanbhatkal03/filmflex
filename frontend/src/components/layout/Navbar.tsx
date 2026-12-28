
import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Search, User, Menu, X, LogOut, Settings } from "lucide-react";
import { 
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

const Navbar: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const isActive = (path: string) => {
    return location.pathname === path;
  };

  return (
    <nav className="bg-filmflex-secondary/95 backdrop-blur-sm sticky top-0 z-50 border-b border-white/10">
      <div className="container mx-auto flex items-center justify-between h-16 px-4">
        <div className="flex items-center">
          <Link to="/" className="flex items-center">
            <h1 className="text-filmflex-primary-text text-2xl font-bold">
              Film<span className="text-white">Flex</span>
            </h1>
          </Link>
          
          <div className="hidden md:block ml-10">
            <NavigationMenu>
              <NavigationMenuList>
                <NavigationMenuItem>
                  <Link to="/" className={cn(
                    "text-gray-300 hover:text-white px-3 py-2 text-sm font-medium", 
                    isActive("/") && "text-white"
                  )}>
                    Home
                  </Link>
                </NavigationMenuItem>
                
                <NavigationMenuItem>
                  <NavigationMenuTrigger className={cn(
                    "text-gray-300 hover:text-white bg-transparent hover:bg-transparent",
                    (isActive("/movies") || isActive("/showtimes")) && "text-white"
                  )}>
                    Movies
                  </NavigationMenuTrigger>
                  <NavigationMenuContent>
                    <ul className="grid gap-3 p-4 w-[200px]">
                      <li>
                        <NavigationMenuLink asChild>
                          <Link to="/movies" className="block select-none space-y-1 rounded-md p-3 leading-none no-underline outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground">
                            <div className="text-sm font-medium">All Movies</div>
                            <p className="line-clamp-2 text-sm leading-snug text-muted-foreground">
                              Browse our complete collection of films
                            </p>
                          </Link>
                        </NavigationMenuLink>
                      </li>
                      <li>
                        <NavigationMenuLink asChild>
                          <Link to="/showtimes" className="block select-none space-y-1 rounded-md p-3 leading-none no-underline outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground">
                            <div className="text-sm font-medium">Showtimes</div>
                            <p className="line-clamp-2 text-sm leading-snug text-muted-foreground">
                              Find movie times at theaters near you
                            </p>
                          </Link>
                        </NavigationMenuLink>
                      </li>
                    </ul>
                  </NavigationMenuContent>
                </NavigationMenuItem>
                
                <NavigationMenuItem>
                  <Link to="/theaters" className={cn(
                    "text-gray-300 hover:text-white px-3 py-2 text-sm font-medium",
                    isActive("/theaters") && "text-white"
                  )}>
                    Theaters
                  </Link>
                </NavigationMenuItem>
                
                <NavigationMenuItem>
                  <Link to="/offers" className={cn(
                    "text-gray-300 hover:text-white px-3 py-2 text-sm font-medium",
                    isActive("/offers") && "text-white"
                  )}>
                    Offers
                  </Link>
                </NavigationMenuItem>
                
                <NavigationMenuItem>
                  <NavigationMenuTrigger className={cn(
                    "text-gray-300 hover:text-white bg-transparent hover:bg-transparent",
                    (isActive("/help") || isActive("/faq") || isActive("/contact")) && "text-white"
                  )}>
                    Support
                  </NavigationMenuTrigger>
                  <NavigationMenuContent>
                    <ul className="grid gap-3 p-4 w-[200px]">
                      <li>
                        <NavigationMenuLink asChild>
                          <Link to="/help" className="block select-none space-y-1 rounded-md p-3 leading-none no-underline outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground">
                            <div className="text-sm font-medium">Help Center</div>
                            <p className="line-clamp-2 text-sm leading-snug text-muted-foreground">
                              Get help with your bookings and account
                            </p>
                          </Link>
                        </NavigationMenuLink>
                      </li>
                      <li>
                        <NavigationMenuLink asChild>
                          <Link to="/faq" className="block select-none space-y-1 rounded-md p-3 leading-none no-underline outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground">
                            <div className="text-sm font-medium">FAQs</div>
                            <p className="line-clamp-2 text-sm leading-snug text-muted-foreground">
                              Answers to commonly asked questions
                            </p>
                          </Link>
                        </NavigationMenuLink>
                      </li>
                      <li>
                        <NavigationMenuLink asChild>
                          <Link to="/contact" className="block select-none space-y-1 rounded-md p-3 leading-none no-underline outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground">
                            <div className="text-sm font-medium">Contact Us</div>
                            <p className="line-clamp-2 text-sm leading-snug text-muted-foreground">
                              Get in touch with our support team
                            </p>
                          </Link>
                        </NavigationMenuLink>
                      </li>
                    </ul>
                  </NavigationMenuContent>
                </NavigationMenuItem>
              </NavigationMenuList>
            </NavigationMenu>
          </div>
        </div>

        <div className="flex items-center">
          <div className="hidden md:block mr-4">
            <div className="relative">
              <input
                type="text"
                placeholder="Search movies..."
                className="bg-gray-800 text-gray-200 px-4 py-2 rounded-full text-sm focus:outline-none focus:ring-1 focus:ring-filmflex-primary w-64"
              />
              <Search className="absolute right-3 top-2 h-5 w-5 text-gray-400" />
            </div>
          </div>

          {isAuthenticated ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="rounded-full" aria-label="Account menu">
                  <Avatar className="h-8 w-8">
                    <AvatarFallback className="bg-filmflex-primary text-white">
                      {user?.name?.charAt(0).toUpperCase() || "U"}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 bg-filmflex-dark border-white/10">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-medium leading-none">{user?.name}</p>
                    <p className="text-xs leading-none text-gray-400">{user?.email}</p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate("/profile")} className="cursor-pointer">
                  <User className="mr-2 h-4 w-4" />
                  <span>Profile Dashboard</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate("/profile?tab=settings")} className="cursor-pointer">
                  <Settings className="mr-2 h-4 w-4" />
                  <span>Settings</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate("/logout")} className="cursor-pointer">
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>Logout</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <div className="hidden md:flex space-x-2">
              <Button variant="ghost" asChild>
                <Link to="/login">Login</Link>
              </Button>
              <Button variant="default" className="bg-filmflex-primary hover:bg-filmflex-primary/90" asChild>
                <Link to="/register">Register</Link>
              </Button>
            </div>
          )}

          <Button 
            variant="ghost" 
            size="icon" 
            className="md:hidden ml-2"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-filmflex-secondary/95 backdrop-blur-sm border-t border-white/10">
          <div className="px-2 pt-2 pb-3 space-y-1">
            <Link 
              to="/" 
              className={`${isActive("/") ? "text-white" : "text-gray-300"} block px-3 py-2 rounded-md text-base font-medium hover:text-white`}
              onClick={() => setMobileMenuOpen(false)}
            >
              Home
            </Link>
            <Link 
              to="/movies" 
              className={`${isActive("/movies") ? "text-white" : "text-gray-300"} block px-3 py-2 rounded-md text-base font-medium hover:text-white`}
              onClick={() => setMobileMenuOpen(false)}
            >
              Movies
            </Link>
            <Link 
              to="/showtimes" 
              className={`${isActive("/showtimes") ? "text-white" : "text-gray-300"} block px-3 py-2 rounded-md text-base font-medium hover:text-white`}
              onClick={() => setMobileMenuOpen(false)}
            >
              Showtimes
            </Link>
            <Link 
              to="/theaters" 
              className={`${isActive("/theaters") ? "text-white" : "text-gray-300"} block px-3 py-2 rounded-md text-base font-medium hover:text-white`}
              onClick={() => setMobileMenuOpen(false)}
            >
              Theaters
            </Link>
            <Link 
              to="/offers" 
              className={`${isActive("/offers") ? "text-white" : "text-gray-300"} block px-3 py-2 rounded-md text-base font-medium hover:text-white`}
              onClick={() => setMobileMenuOpen(false)}
            >
              Offers
            </Link>
            <Link 
              to="/help" 
              className={`${isActive("/help") ? "text-white" : "text-gray-300"} block px-3 py-2 rounded-md text-base font-medium hover:text-white`}
              onClick={() => setMobileMenuOpen(false)}
            >
              Help
            </Link>
            <Link 
              to="/contact" 
              className={`${isActive("/contact") ? "text-white" : "text-gray-300"} block px-3 py-2 rounded-md text-base font-medium hover:text-white`}
              onClick={() => setMobileMenuOpen(false)}
            >
              Contact
            </Link>
            
            {isAuthenticated ? (
              <div className="pt-4 pb-3 border-t border-white/10">
                <div className="flex items-center px-3">
                  <div className="flex-shrink-0">
                    <Avatar className="h-10 w-10">
                      <AvatarFallback className="bg-filmflex-primary text-white">
                        {user?.name?.charAt(0).toUpperCase() || "U"}
                      </AvatarFallback>
                    </Avatar>
                  </div>
                  <div className="ml-3">
                    <div className="text-base font-medium text-white">{user?.name}</div>
                    <div className="text-sm font-medium text-gray-400">{user?.email}</div>
                  </div>
                </div>
                <div className="mt-3 space-y-1 px-2">
                  <Link 
                    to="/profile" 
                    className="block px-3 py-2 rounded-md text-base font-medium text-gray-300 hover:text-white"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Profile Dashboard
                  </Link>
                  <Link 
                    to="/profile?tab=settings" 
                    className="block px-3 py-2 rounded-md text-base font-medium text-gray-300 hover:text-white"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Settings
                  </Link>
                  <Link 
                    to="/logout" 
                    className="block px-3 py-2 rounded-md text-base font-medium text-gray-300 hover:text-white"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Logout
                  </Link>
                </div>
              </div>
            ) : (
              <div className="pt-4 pb-3 border-t border-white/10">
                <div className="flex items-center justify-center space-x-2">
                  <Button variant="outline" size="sm" className="w-full" asChild>
                    <Link to="/login" onClick={() => setMobileMenuOpen(false)}>Login</Link>
                  </Button>
                  <Button variant="default" size="sm" className="w-full bg-filmflex-primary hover:bg-filmflex-primary/90" asChild>
                    <Link to="/register" onClick={() => setMobileMenuOpen(false)}>Register</Link>
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navbar;
