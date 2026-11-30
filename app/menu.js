export const fruits = [
  { id: 'mango', name: 'Mango', icon: '🥭', color: '#f8dda1', x: '52%', y: '49%', rotation: -12 },
  { id: 'strawberry', name: 'Strawberry', icon: '🍓', color: '#f8d4cb', x: '35%', y: '54%', rotation: -20 },
  { id: 'kiwi', name: 'Kiwi', icon: '🥝', color: '#dce7b4', x: '66%', y: '53%', rotation: 23 },
  { id: 'pineapple', name: 'Pineapple', icon: '🍍', color: '#f6e5af', x: '42%', y: '40%', rotation: -20 },
  { id: 'blueberry', name: 'Blueberry', icon: '🫐', color: '#e1dbef', x: '60%', y: '41%', rotation: 16 },
];

export const plans = {
  bowl: { name: 'Fruit Bowl', price: 149, description: 'Your choice of fruit in a single bowl.' },
  water: { name: 'Citrus Mint Detox Water', price: 59, description: 'Lime, cucumber and mint in chilled infused water.' },
  duo: { name: 'The Fresh Duo', price: 179, description: 'A fruit bowl and citrus mint water together.' },
};

export const priceLabel = price => `₹${price}`;
export const regularDuoPrice = plans.bowl.price + plans.water.price;
export const storageKey = 'kayals-kitchen-plan';
