import 'package:flutter/material.dart';
import '../common/loaders/app_loader.dart';
import '../common/network_image_with_loader.dart';
import '../../../ui/themes/colors.dart';

class TouristPlaceHeader extends StatelessWidget {
  final String image;
  final String name;
  final String category;
  final bool isVisited;
  final VoidCallback onVisitedTap;
  final Widget? shareButton;
  final bool savingVisit;

  const TouristPlaceHeader({
    super.key,
    required this.image,
    required this.name,
    required this.category,
    required this.isVisited,
    required this.onVisitedTap,
    this.shareButton,
    this.savingVisit = false,
  });

  @override
  Widget build(BuildContext context) {
    return SliverAppBar(
      expandedHeight: 280,
      pinned: true,
      backgroundColor: AppColors.textPrimary,
      actions: [
        if (shareButton != null)
          Material(
            color: Colors.white,
            shape: const CircleBorder(),
            child: shareButton,
          ),
      ],
      flexibleSpace: FlexibleSpaceBar(
        background: Stack(
          fit: StackFit.expand,
          children: [
            NetworkImageWithLoader(imageUrl: image, fit: BoxFit.cover),

            /// Overlay
            Container(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  colors: [
                    Colors.transparent,
                    AppColors.textPrimary.withValues(alpha: 0.8),
                  ],
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                ),
              ),
            ),

            /// TEXT
            Positioned(
              bottom: 20,
              left: 16,
              right: 80,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    name,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 26,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  if (category.isNotEmpty)
                    Text(
                      category,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: Colors.white70,
                        fontSize: 16,
                      ),
                    ),
                ],
              ),
            ),

            /// BUTTON
            Positioned(
              top: MediaQuery.of(context).padding.top + 64,
              right: 16,
              child: AnimatedScale(
                scale: isVisited ? 1.2 : 1,
                duration: const Duration(milliseconds: 250),
                child: Material(
                  color: Colors.white,
                  shape: const CircleBorder(),
                  child: InkWell(
                    customBorder: const CircleBorder(),
                    onTap: onVisitedTap,
                    child: Padding(
                      padding: const EdgeInsets.all(10),
                      child: savingVisit
                          ? const AppLoader(
                              fullscreen: false,
                              compact: true,
                              message: 'Actualizando visita...',
                            )
                          : Icon(
                              isVisited ? Icons.check : Icons.place_outlined,
                              color: isVisited
                                  ? Colors.green
                                  : AppColors.lightBlue,
                            ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
