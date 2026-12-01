export const fruits = [
  { id: 'mango', name: 'Mango', color: '#f8dda1' },
  { id: 'strawberry', name: 'Strawberry', color: '#f8d4cb' },
  { id: 'kiwi', name: 'Kiwi', color: '#dce7b4' },
  { id: 'pineapple', name: 'Pineapple', color: '#f6e5af' },
  { id: 'blueberry', name: 'Blueberry', color: '#e1dbef' },
  { id: 'apple', name: 'Apple', color: '#f1ddd2' },
  { id: 'banana', name: 'Banana', color: '#f4e8b6' },
  { id: 'grapes', name: 'Grapes', color: '#e6ecc1' },
  { id: 'watermelon', name: 'Watermelon', color: '#f6d5d8' },
];

export const plans = {
  bowl: { name: 'Fruit Bowl', price: 149, description: 'Your choice of fruit in a single bowl.' },
  water: { name: 'Citrus Mint Detox Water', price: 59, description: 'Lime, cucumber and mint in chilled infused water.' },
  duo: { name: 'The Fresh Duo', price: 179, description: 'A fruit bowl and citrus mint water together.' },
};

export const priceLabel = price => `₹${price}`;
export const regularDuoPrice = plans.bowl.price + plans.water.price;
export const deliveryAreas = ['Vandalur', 'Ambattur', 'Avadi', 'Madhuravoyal'];
export const deliveryPinLink = (latitude, longitude) => typeof latitude === 'number' && typeof longitude === 'number'
  ? `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`
  : '';

export const deliverySchedules = {
  trial: '2-day trial',
  weekly: 'Weekly',
  monthly: 'Monthly',
};

export const orderSchedules = { ...deliverySchedules, fortnightly: 'Fortnightly' };
