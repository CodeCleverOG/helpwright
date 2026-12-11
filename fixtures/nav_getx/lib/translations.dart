import 'package:get/get.dart';

class AppTranslations extends Translations {
  @override
  Map<String, Map<String, String>> get keys => {
    'en_US': {
      'shop': 'Shop',
      'cart': 'Cart',
      'add_to_cart': 'Add to cart',
      'added_title': 'Added',
      'added_message': 'The item is in your cart',
      'about': 'About',
      'view_product': 'View product',
      'product': 'Product',
      'clear_cart': 'Clear cart',
      'clear_title': 'Clear the cart?',
      'clear_body': 'All items will be removed.',
      'share': 'Share',
      'copy_link': 'Copy link',
      'start_over': 'Start over',
    },
    'es_ES': {
      'shop': 'Tienda',
      'cart': 'Carrito',
      'add_to_cart': 'Añadir al carrito',
      'added_title': 'Añadido',
      'added_message': 'El artículo está en tu carrito',
      'about': 'Acerca de',
      'view_product': 'Ver producto',
      'product': 'Producto',
      'clear_cart': 'Vaciar carrito',
      'clear_title': '¿Vaciar el carrito?',
      'clear_body': 'Se eliminarán todos los artículos.',
      'share': 'Compartir',
      'copy_link': 'Copiar enlace',
    },
  };
}
