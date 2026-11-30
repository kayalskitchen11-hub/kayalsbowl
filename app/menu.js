export const fruits = [
  { id: 'mango', name: 'Mango', color: '#f8dda1' },
  { id: 'strawberry', name: 'Strawberry', color: '#f8d4cb' },
  { id: 'kiwi', name: 'Kiwi', color: '#dce7b4' },
  { id: 'pineapple', name: 'Pineapple', color: '#f6e5af' },
  { id: 'blueberry', name: 'Blueberry', color: '#e1dbef' },
];

export const plans = {
  bowl: { name: 'Fruit Bowl', price: 149, description: 'Your choice of fruit in a single bowl.' },
  water: { name: 'Citrus Mint Detox Water', price: 59, description: 'Lime, cucumber and mint in chilled infused water.' },
  duo: { name: 'The Fresh Duo', price: 179, description: 'A fruit bowl and citrus mint water together.' },
};

export const priceLabel = price => `₹${price}`;
export const regularDuoPrice = plans.bowl.price + plans.water.price;
export const storageKey = 'kayals-kitchen-plan';
